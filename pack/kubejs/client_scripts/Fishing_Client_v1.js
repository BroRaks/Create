// kubejs/client_scripts/Fishing_Client_v1.js
// 🎣 커스텀 낚시 클라이언트 v2 (2026-12-25 대개편) — 원신식 좌우 장력 밀당 오버레이 · 미끼/낚싯대 툴팁 ·
//    물고기 판매 / 낚시 도감 / 미끼·낚싯대 상점 화면
//
// ── 장력 밀당 미니게임 (새 단축키 없음) ───────────────────────────
//   · 서버가 fishing:minigame_start → fishing:minigame_round → fishing:minigame_state(100ms 마다) 를 보낸다.
//   · 화면 중앙에 창 없이 떠오르는 원신풍 v3 UI — 캡슐 게이지 + 금빛 <> 존(물고기) + 흰 바늘(내 찌)
//     + 아래 메달리온 진행 아크 (텍스처: kubejs:textures/gui/fishing_v3/*.png).
//     초록 구간 안에 바늘을 유지하면 아크가 차고, 벗어나면 빠르게 준다.
//   · 렌더 프레임 dt 물리 스텝(stepSim) + 서브픽셀 바늘 + 서버 보정 lerp + 입력 스로틀 제거로 커서가 부드럽게 움직인다.
//   · 조작: 우클릭/좌클릭/Space 를 '꾹 누르면' 커서가 오른쪽으로, '떼면' 왼쪽으로 움직인다.
//     누름/뗌이 바뀔 때만 fishing:minigame_input {sid, round, hold} 를 보낸다(판정·진행도는 서버가 계산).
//   · Space 조작(2026-12-26): 미니게임 중·종료 직후 Space 를 뗄 때까지 keyJump 클릭 대기열·눌림 상태를 비워 점프가 새지 않는다.
//   · 미니게임 중에는 InteractionKeyMappingTriggered 를 취소해 낚싯대를 다시 던지거나 블록을 캐지 못하게 막는다.
//   · 채팅/인벤토리 등 화면이 열리면 fishing:minigame_cancel 을 보내 세션을 안전 종료한다.
//
// ── 툴팁 ─────────────────────────────────────────────────────────
//   · kubejs:fish_* → 등급·크기·무게·판정·판매가·기록 배지
//   · kubejs:bait_* → 미끼 효과·잔량 안내 · kubejs:rod_* → 낚싯대 단계·보정치
//
// ── 화면 (메뉴 › 물고기 판매 / /물고기도감 / /낚시상점) ────────────
//   · 한 창 안에 탭 3개: [물고기 판매] [낚시 도감] [미끼·낚싯대]
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 · global 새 키 대입 금지.
(function () {
  var F = (typeof global !== 'undefined' && global) ? global.FishingCore : null
  var TAG = '[낚시UI] '
  if (!F) {
    try { console.error(TAG + 'Fishing_Shared_v1.js 가 없어 커스텀 낚시 UI를 켜지 못했습니다.') } catch (e0) {}
    return
  }
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) {
    try { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.') } catch (e1) {}
    return
  }

  var CH_START = 'fishing:minigame_start'
  var CH_ROUND = 'fishing:minigame_round'
  var CH_STATE = 'fishing:minigame_state'
  var CH_FEEDBACK = 'fishing:minigame_feedback'
  var CH_RESULT = 'fishing:minigame_result'
  var CH_INPUT = 'fishing:minigame_input'
  var CH_CANCEL = 'fishing:minigame_cancel'
  var CH_CONTEST_HUD = 'fishing:contest_hud'
  var CH_ROD_REQUEST = 'fishing:rod_request'
  var CH_ROD_EQUIP = 'fishing:rod_equip'
  var CH_ROD_STATE = 'fishing:rod_state'

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ': ' + err) } catch (e0) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ── 색 팔레트 (다크 베이지 & 올리브 + 물빛) ───────────────────────
  var C = {
    bg: (0xF21C1914 | 0),
    bgHi: (0xE62A2720 | 0),
    shadow: (0x88000000 | 0),
    border: (0xFF8E9A5B | 0),
    borderHi: (0xFFDDE3A6 | 0),
    borderDk: (0xFF4E5632 | 0),
    ink: (0xFF14110E | 0),
    cream: (0xFFF4F1EA | 0),
    creamDim: (0xFFC9C2B2 | 0),
    grey: (0xFFA8A294 | 0),
    greyDk: (0xFF6E685E | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    green: (0xFF35C97A | 0),
    greenHi: (0xFF8CF0B4 | 0),
    red: (0xFFE5484D | 0),
    redHi: (0xFFFF9A8A | 0),
    water: (0xFF3FA9B8 | 0),
    waterHi: (0xFF9CE8F0 | 0),
    waterDk: (0xFF1F5C66 | 0),
    track: (0xFF12161F | 0),
    zone: (0xCC2E9E62 | 0),
    zoneEdge: (0xFF7DF2B0 | 0),
    zoneOut: (0xCC9E2E2E | 0),
    zoneOutEdge: (0xFFFF8A8A | 0),
    trackTick: (0x66A8A294 | 0),
    common: (0xFFF4F1EA | 0),
    uncommon: (0xFF8CE99A | 0),
    rare: (0xFF74D6F2 | 0),
    legendary: (0xFFFFD257 | 0),
    mythic: (0xFFF2A6FF | 0)
  }
  function gradeColor(id) {
    if (id === 'uncommon') return C.uncommon
    if (id === 'rare') return C.rare
    if (id === 'legendary') return C.legendary
    if (id === 'mythic') return C.mythic
    return C.common
  }

  // ── 패킷 읽기 ──────────────────────────────────────────────────
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try { if (typeof d.getString === 'function') { var s = String(d.getString(key) || ''); if (s) return s } } catch (e1) {}
    try {
      var raw = d[key]
      if (raw !== undefined && raw !== null) {
        var r = String(raw)
        if (r.length >= 2 && r.charAt(0) === '"' && r.charAt(r.length - 1) === '"') r = r.substring(1, r.length - 1)
        if (r && r !== 'undefined' && r !== 'null') return r
      }
    } catch (e2) {}
    return defVal === undefined ? '' : defVal
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e1) {}
    try {
      if (typeof d.getInt === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n2 = Number(d.getInt(key))
          if (isFinite(n2)) return n2
        }
      }
    } catch (e2) {}
    try { var v = Number(d[key]); if (isFinite(v)) return v } catch (e3) {}
    return defVal
  }
  function eventData(event) {
    try { if (event && event.data) return event.data } catch (e1) {}
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 장력 미니게임 상태
  // ══════════════════════════════════════════════════════════════
  var mg = null      // 진행 중 미니게임
  var result = null  // 결과 배너
  // 미니게임 종료 직후 재던지기 방지: 종료 후 700ms 잠금 + 우클릭을 뗀 뒤에만 해제
  var RECAST_LOCK_MS = 700
  var recastLockUntil = 0
  var recastNeedRelease = false
  var rightBtnDown = false
  // 2026-12-26 형락님 — Space 키로도 조작 + 미니게임 중·종료 직후 점프(keyJump) 차단
  //   · 바닐라 KeyboardHandler 는 KeyMapping.set/click 을 먼저 처리한 뒤 InputEvent$Key 를 쏜다(NeoForge 1.21.1).
  //     그래서 Space 를 누르면 keyJump 클릭 대기열이 이미 쌓인 상태 — 핸들러에서 즉시 비우고 setDown(false) 로 막는다.
  //   · 게임이 끝날 때 Space 를 아직 붙들고 있으면, 유저가 실제로 뗄 때까지(물리 isKeyDown=false) 래치로 계속 억제해
  //     종료 직후 폴짝 점프하지 않는다.
  var SPACE_GLFW_KEY = 32
  var JUMP_LATCH_GUARD_MS = 4000   // 물리 키 상태를 못 읽는 환경에서 래치가 영구 유지되지 않게 하는 상한
  var mouseHoldBtn = { 0: false, 1: false }
  var spaceHoldDown = false
  var jumpLatchOn = false
  var jumpLatchUntil = 0
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (eIC) { McInputConstants = null }

  function onStartPacket(event) {
    var d = eventData(event)
    if (!d) return
    var sid = dStr(d, 'sid', '')
    if (!sid) return
    var gradeId = dStr(d, 'grade', 'common')
    var g = F.gradeOf(gradeId)
    mg = {
      sid: sid,
      gradeId: gradeId,
      gradeName: dStr(d, 'gradeName', g ? g.name : gradeId),
      hint: dStr(d, 'hint', ''),
      rodLevel: Math.floor(dNum(d, 'rodLevel', 0)),
      rodName: dStr(d, 'rodName', ''),
      baitName: dStr(d, 'baitName', ''),
      baitLeft: Math.floor(dNum(d, 'baitLeft', 0)),
      roundActive: false,
      params: null,
      mods: { boxMult: 1, rodBoxMult: 1, baitBoxMult: 1, chargeMult: 1, decayMult: 1 },
      sim: null,
      introMs: Math.max(0, dNum(d, 'introMs', F.TENSION.introMs)),
      roundStartAt: 0,
      startSoundPlayed: false,
      lastSimAt: 0,
      corrX: 0,
      tErr: 0,
      progErr: 0,
      hold: false,
      lastHoldSent: '',
      lastInputAt: 0,
      strikes: 0,
      maxStrikes: 0,
      flashUntil: 0,
      flashKind: '',
      flashText: ''
    }
    result = null
    mouseHoldBtn[0] = false
    mouseHoldBtn[1] = false
    spaceHoldDown = false
  }

  function onRoundPacket(event) {
    var d = eventData(event)
    if (!d || !mg) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var now = Date.now()
    var params = {
      half: dNum(d, 'half', 0.1),
      boxWidth: dNum(d, 'boxWidth', 0.2),
      zoneRate: dNum(d, 'zoneRate', 0.2),
      swingAmp: dNum(d, 'swingAmp', 0),
      swingFreq: dNum(d, 'swingFreq', 2),
      burstAmp: dNum(d, 'burstAmp', 0),
      burstFreq: dNum(d, 'burstFreq', 0),
      phase1: dNum(d, 'phase1', 0),
      phase2: dNum(d, 'phase2', 0),
      cursorV: dNum(d, 'cursorV', 0.5),
      cursorAccel: dNum(d, 'cursorAccel', 5),
      chargeRate: dNum(d, 'chargeRate', 0.3),
      decayRate: dNum(d, 'decayRate', 0.5),
      timeLimit: dNum(d, 'timeLimit', 30000),
      lo: dNum(d, 'lo', 0.1),
      span: dNum(d, 'span', 0.8),
      rodK: dNum(d, 'rodK', 1)
    }
    mg.params = params
    mg.mods = {
      boxMult: Math.max(0.5, dNum(d, 'boxMult', 1)),
      rodBoxMult: Math.max(0.5, dNum(d, 'rodBoxMult', dNum(d, 'boxMult', 1))),
      baitBoxMult: Math.max(0.5, dNum(d, 'baitBoxMult', 1)),
      chargeMult: Math.max(0.5, dNum(d, 'chargeMult', 1)),
      decayMult: Math.max(0.5, dNum(d, 'decayMult', 1))
    }
    mg.introMs = Math.max(0, dNum(d, 'introMs', F.TENSION.introMs))
    var startP = F.clamp01(dNum(d, 'startProgress', F.TENSION.startProgress))
    var cx = F.clamp01(dNum(d, 'cursorStart', F.TENSION.cursorStart))
    var halfEff = F.tensionHalf(params, mg.mods)
    mg.sim = { t: 0, x: cx, v: 0, zone: F.zoneAt(params, 0), progress: startP, inside: false, halfEff: halfEff }
    mg.roundStartAt = now + mg.introMs
    mg.startSoundPlayed = false
    mg.lastSimAt = mg.roundStartAt
    mg.corrX = 0
    mg.tErr = 0
    mg.progErr = 0
    mg.roundActive = true
    mg.lastHoldSent = ''
    mg.lastInputAt = 0
    if (now > mg.flashUntil) { mg.flashKind = ''; mg.flashText = '' }
  }

  // 서버 권위 상태 보정 — 100ms 패킷마다 커서를 덮어쓰고 속도를 0으로 꺾던 하드 스냅을 없앴다(뚝뚝 끊김 원인).
  //   패킷의 위치·진행도·시각 차이는 '오차'로만 저장해 두고 stepSim 뒤 applyServerCorrections 가 천천히 흡수한다.
  //   sim.v 는 절대 리셋하지 않는다. |차이|가 아주 클 때(패킷 지연 등)만 즉시 맞춘다.
  function onStatePacket(event) {
    var d = eventData(event)
    if (!d || !mg || !mg.roundActive || !mg.sim || !mg.params) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var now = Date.now()
    if (now < mg.roundStartAt) return
    var stT = dNum(d, 't', 0) / 1000
    var tDiff = stT - mg.sim.t
    if (Math.abs(tDiff) > 0.6) { mg.sim.t = Math.max(0, stT); mg.tErr = 0 }
    else mg.tErr = tDiff
    var cursor = dNum(d, 'cursor', NaN)
    if (isFinite(cursor)) {
      var cdiff = F.clamp01(cursor) - mg.sim.x
      if (Math.abs(cdiff) > 0.30) { mg.sim.x = F.clamp01(cursor); mg.corrX = 0 }
      else mg.corrX = F.clamp(cdiff, -0.25, 0.25)
    }
    var prog = dNum(d, 'progress', NaN)
    if (isFinite(prog)) {
      var pdiff = F.clamp01(prog) - mg.sim.progress
      if (Math.abs(pdiff) > 0.25) { mg.sim.progress = F.clamp01(prog); mg.progErr = 0 }
      else mg.progErr = pdiff
    }
    var half = dNum(d, 'half', NaN)
    if (isFinite(half) && half > 0.005) mg.sim.halfEff = half
    // zone 은 시각 t 의 결정론적 함수라 클라 stepTension 이 매 스텝 다시 계산한다 — 패킷 zone 으로 100ms 마다 덮어쓰지 않는다.
  }

  function onFeedbackPacket(event) {
    var d = eventData(event)
    if (!d || !mg) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var kind = dStr(d, 'kind', '')
    var now = Date.now()
    if (kind === 'inside') {
      mg.flashUntil = now + 260
      mg.flashKind = 'good'
      mg.flashText = '장력 유지!'
    } else if (kind === 'outside') {
      mg.flashUntil = now + 300
      mg.flashKind = 'miss'
      mg.flashText = '장력 이탈!'
    }
  }

  function onResultPacket(event) {
    var d = eventData(event)
    if (!d) return
    var sid = dStr(d, 'sid', '')
    if (mg && sid && sid !== mg.sid) return
    var outcome = dStr(d, 'outcome', 'fail')
    if (outcome !== 'perfect' && outcome !== 'caught') outcome = 'fail'
    var now = Date.now()
    mg = null
    recastLockUntil = now + RECAST_LOCK_MS
    recastNeedRelease = rightBtnDown
    var hide = outcome === 'fail' ? 2300 : 3200
    if (dNum(d, 'worldRecord', 0) > 0 || dNum(d, 'completed', 0) > 0 || dNum(d, 'firstBonus', 0) > 0) hide = 4200
    result = {
      outcome: outcome,
      reason: dStr(d, 'reason', ''),
      reasonText: dStr(d, 'reasonText', ''),
      fishName: dStr(d, 'fishName', ''),
      fishId: dStr(d, 'fishId', ''),
      gradeId: dStr(d, 'grade', 'common'),
      gradeName: dStr(d, 'gradeName', ''),
      sizeCm: dNum(d, 'sizeCm', 0),
      weightKg: dNum(d, 'weightKg', 0),
      tier: dStr(d, 'tier', 'normal'),
      price: dNum(d, 'price', 0),
      perfect: dNum(d, 'perfect', 0) > 0,
      record: dNum(d, 'record', 0) > 0,
      first: dNum(d, 'first', 0) > 0,
      discovered: Math.floor(dNum(d, 'discovered', 0)),
      totalSpecies: Math.floor(dNum(d, 'totalSpecies', F.FISH.length)),
      firstBonus: Math.floor(dNum(d, 'firstBonus', 0)),
      worldRecord: dNum(d, 'worldRecord', 0) > 0,
      worldSize: dNum(d, 'worldSize', 0),
      completed: dNum(d, 'completed', 0) > 0,
      completePaid: Math.floor(dNum(d, 'completePaid', 0)),
      startAt: now,
      hideAt: now + hide
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 입력 — 우클릭 · 좌클릭 · Space 를 '꾹(hold) / 떼기(release)'
  // ══════════════════════════════════════════════════════════════
  function screenOpen() {
    try { return mc.screen !== null && mc.screen !== undefined } catch (e1) { return false }
  }
  //   누름/뗌은 상태가 바뀐 순간 바로 보낸다 — 20ms 드롭 스로틀을 없애 빠른 탭의 최종 상태가 버려지지 않는다.
  function sendHoldState(force) {
    if (!mg || !mg.roundActive) return false
    if (screenOpen()) return false
    if (!mc.player) return false
    var key = mg.hold ? '1' : '0'
    if (!force && mg.lastHoldSent === key) return false
    var now = Date.now()
    try {
      mc.player.sendData(CH_INPUT, { sid: mg.sid, round: 0, hold: mg.hold ? 1 : 0 })
    } catch (e1) { logOnce('send_input', e1); return false }
    mg.lastHoldSent = key
    mg.lastInputAt = now
    return true
  }
  function setHold(h) {
    if (!mg || !mg.roundActive) return
    mg.hold = !!h
    sendHoldState(false)
  }
  // 좌클·우클·Space 중 하나라도 눌려 있으면 hold — 한 입력을 떼도 다른 입력이 남아 있으면 유지된다.
  function refreshHold() {
    if (!mg || !mg.roundActive) return
    setHold(!!(mouseHoldBtn[0] || mouseHoldBtn[1] || spaceHoldDown))
  }
  function jumpKeyMapping() {
    try {
      var o = mc.options
      if (o && o.keyJump) return o.keyJump
    } catch (e0) {}
    return null
  }
  function isJumpKeyCode(key, scanCode) {
    if (Number(key) === SPACE_GLFW_KEY) return true
    var km = jumpKeyMapping()
    try {
      if (km && typeof km.matches === 'function') return !!km.matches(Number(key) || 0, Number(scanCode) || 0)
    } catch (e1) {}
    return false
  }
  // 점프 키 대기열·눌림 상태를 비운다 — 바닐라 handleKeybinds(keyJump.consumeClick · KeyboardInput 의 isDown) 보다 먼저
  //   실행돼야 점프가 안 나간다. InputEvent$Key 는 바닐라가 click/set 을 마친 뒤에 오므로 이벤트 핸들러에서 즉시 부른다.
  function suppressJumpInput() {
    var km = jumpKeyMapping()
    if (!km) return false
    try {
      if (typeof km.consumeClick === 'function') {
        var n = 0
        while (n < 8 && km.consumeClick()) n++
      }
    } catch (e1) {}
    try { if (typeof km.setDown === 'function') km.setDown(false) } catch (e2) {}
    return true
  }
  // 물리 Space 키 상태 — true=눌림 · false=떼어짐 · null=확인 불가(목/창 핸들 없음)
  function spacePhysDown() {
    try {
      if (!McInputConstants) return null
      var win = mc.getWindow()
      var handle = win.getWindow()
      if (handle === undefined || handle === null) return null
      return !!McInputConstants.isKeyDown(handle, SPACE_GLFW_KEY)
    } catch (e0) { return null }
  }
  // 매 틱: 미니게임 중에는 항상 점프를 막고, 끝난 뒤에는 Space 를 뗄 때까지 래치로 막는다.
  function guardJumpTick() {
    var active = !!(mg && mg.roundActive)
    if (active) {
      jumpLatchOn = true
      jumpLatchUntil = Date.now() + JUMP_LATCH_GUARD_MS
      suppressJumpInput()
      return
    }
    if (!jumpLatchOn) return
    var phys = spacePhysDown()
    if (phys !== null) {
      if (!phys) { jumpLatchOn = false; suppressJumpInput(); return }
      suppressJumpInput()
      return
    }
    if (!spaceHoldDown || Date.now() > jumpLatchUntil) {
      jumpLatchOn = false
      suppressJumpInput()
      return
    }
    suppressJumpInput()
  }
  function cancelLocalAndTellServer() {
    if (!mg) return
    var sid = mg.sid
    mg = null
    try { if (mc.player) mc.player.sendData(CH_CANCEL, { sid: sid }) } catch (e1) {}
  }

  // 렌더 프레임 dt 물리 스텝 — 화면이 그려지는 매 프레임(drawMinigame)과 클라 틱 양쪽에서 부른다.
  //   같은 lastSimAt 델타를 나눠 쓰므로 같은 시각에 두 번 불려도 dt=0(또는 남은 델타만)이라 중복 적분이 없다.
  //   dt 는 0~0.25초로 클램프, 25ms 서브스텝으로 서버(F.stepTension)와 같은 식을 적분한다.
  function stepSim(now) {
    if (!mg || !mg.roundActive || !mg.sim || !mg.params) return
    if (now < mg.roundStartAt) return
    var dt = (now - mg.lastSimAt) / 1000
    if (!(dt > 0)) { mg.lastSimAt = now; return }
    mg.lastSimAt = now
    if (dt > 0.25) dt = 0.25
    var rem = dt
    while (rem > 0.0001) {
      var step = rem > 0.025 ? 0.025 : rem
      rem -= step
      F.stepTension(mg.params, mg.sim, mg.hold, step, mg.mods)
    }
    applyServerCorrections(dt)
  }
  // 서버 보정 오차를 매 프레임 조금씩 흡수 — 위치(초당 8배)·진행도(10배)·시각(4배) 지수 수렴. sim.v 는 건드리지 않는다.
  function applyServerCorrections(dt) {
    if (!mg || !mg.sim) return
    var sim = mg.sim
    if (mg.corrX) {
      var kx = Math.min(1, dt * 8)
      sim.x = F.clamp01(sim.x + mg.corrX * kx)
      mg.corrX = mg.corrX * (1 - kx)
      if (Math.abs(mg.corrX) < 0.0005) mg.corrX = 0
    }
    if (mg.progErr) {
      var kp = Math.min(1, dt * 10)
      sim.progress = F.clamp01(sim.progress + mg.progErr * kp)
      mg.progErr = mg.progErr * (1 - kp)
      if (Math.abs(mg.progErr) < 0.0005) mg.progErr = 0
    }
    if (mg.tErr) {
      var kt = Math.min(1, dt * 4)
      sim.t = Math.max(0, sim.t + mg.tErr * kt)
      mg.tErr = mg.tErr * (1 - kt)
      if (Math.abs(mg.tErr) < 0.0005) mg.tErr = 0
    }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$InteractionKeyMappingTriggered', function (event) {
      safe('input_use', function () {
        if (screenOpen()) return
        var use = false
        var atk = false
        try { use = !!event.isUseItem() } catch (e1) {}
        try { atk = !!event.isAttack() } catch (e2) {}
        if (mg && mg.roundActive) {
          if (!use && !atk) return
          try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e3) {}
          return
        }
        // 미니게임 종료 직후: 잠금 시간 안이거나 우클릭을 아직 안 뗐으면 사용(던지기) 차단
        if (use && (Date.now() < recastLockUntil || recastNeedRelease)) {
          try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e4) {}
        }
      })
    })
  } catch (eIn1) { logOnce('input_use_reg', eIn1) }

  // 마우스 좌/우 버튼: 누름(action 1) = 당기기, 뗌(action 0) = 놓기
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$MouseButton$Pre', function (event) {
      safe('input_mouse', function () {
        var action = 0
        var btn = -1
        try { action = Number(event.getAction()) } catch (e1) { try { action = Number(event.action) } catch (e2) {} }
        try { btn = Number(event.getButton()) } catch (e3) { try { btn = Number(event.button) } catch (e4) {} }
        if (btn === 1) {
          if (action === 1) rightBtnDown = true
          else if (action === 0) { rightBtnDown = false; recastNeedRelease = false }
        }
        if (btn === 0 || btn === 1) {
          if (action === 1) mouseHoldBtn[btn] = true
          else if (action === 0) mouseHoldBtn[btn] = false
        }
        if (!mg || !mg.roundActive) return
        if (screenOpen()) return
        if (btn !== 0 && btn !== 1) return
        if (action === 1 || action === 0) refreshHold()
      })
    })
  } catch (eIn2) { logOnce('input_mouse_reg', eIn2) }

  // Space: 누름 = 당기기, 뗌 = 놓기 + 점프(keyJump) 차단
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      safe('input_key', function () {
        var key = 0
        var scan = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (e1) { try { key = Number(event.key) } catch (e2) {} }
        try { scan = Number(event.getScanCode()) } catch (e3) { try { scan = Number(event.scanCode) } catch (e4) {} }
        try { action = Number(event.getAction()) } catch (e5) { try { action = Number(event.action) } catch (e6) {} }
        if (!isJumpKeyCode(key, scan)) return
        var pressed = (action === 1 || action === 2)   // GLFW_PRESS · GLFW_REPEAT
        var released = (action === 0)
        if (!pressed && !released) return
        var active = !!(mg && mg.roundActive) && !screenOpen()
        if (active) {
          // 점프 차단 먼저 — 이 이벤트 시점엔 바닐라가 이미 keyJump 를 눌림 + 클릭 대기열에 넣은 뒤다
          suppressJumpInput()
          spaceHoldDown = pressed
          jumpLatchOn = true
          jumpLatchUntil = Date.now() + JUMP_LATCH_GUARD_MS
          refreshHold()
          return
        }
        if (released) {
          spaceHoldDown = false
          if (jumpLatchOn) { jumpLatchOn = false; suppressJumpInput() }
          return
        }
        // 미니게임이 없을 때: 직전 미니게임에서 붙들고 있던 점프 키가 아직 눌려 있으면 계속 막는다
        if (jumpLatchOn) {
          var phys = spacePhysDown()
          if (phys === null ? (Date.now() <= jumpLatchUntil) : phys) suppressJumpInput()
          else jumpLatchOn = false
        }
      })
    })
  } catch (eIn3) { logOnce('input_key_reg', eIn3) }

  // 점프 차단을 handleKeybinds 보다 먼저 — 틱 시작(ClientTickEvent$Pre)에서도 keyJump 대기열을 비운다
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ClientTickEvent$Pre', function (event) {
      safe('jump_pre', function () { guardJumpTick() })
    })
  } catch (ePre) { logOnce('jump_pre_reg', ePre) }

  // GUI(채팅·인벤토리·일시정지 등)가 열리면 세션 안전 종료
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Opening', function (event) {
      safe('screen_open', function () {
        if (mg) cancelLocalAndTellServer()
      })
    })
  } catch (eScr) { logOnce('screen_reg', eScr) }

  // 클라이언트 틱 — 화면 열림 · 정리 · 시작음 (물리 적분은 stepSim: 렌더 프레임과 여기 양쪽에서 부른다)
  try {
    if (ClientEvents.tick) {
      ClientEvents.tick(function (event) {
        safe('tick', function () {
          if (!mc.player) {
            if (mg) mg = null
            if (result) result = null
            return
          }
          if (mg && screenOpen()) cancelLocalAndTellServer()
          var now = Date.now()
          if (result && now > result.hideAt + 400) result = null
          // Space 물리 상태 폴링(키 이벤트 누락 대비) — 미니게임 중일 때만 hold 에 반영
          if (mg && mg.roundActive && !screenOpen()) {
            var physSpace = spacePhysDown()
            if (physSpace !== null && physSpace !== spaceHoldDown) { spaceHoldDown = physSpace; refreshHold() }
          }
          guardJumpTick()
          if (!mg || !mg.roundActive || !mg.sim || !mg.params) return
          if (now > mg.roundStartAt + mg.params.timeLimit + 6000) { mg = null; return }
          if (now < mg.roundStartAt) return
          if (!mg.startSoundPlayed) {
            mg.startSoundPlayed = true
            playStartSound()
          }
          // 물리 스텝은 stepSim 하나로 통합 — 렌더 프레임(drawMinigame)과 여기 양쪽에서 부른다(중복 적분 없음)
          stepSim(now)
          // 진행 상태가 바뀌면(누름/뗌) 서버로 다시 보낸다 — 준비 시간 중 눌러 둔 경우도 반영
          sendHoldState(false)
        })
      })
    }
  } catch (eTick) { logOnce('tick_reg', eTick) }
  try {
    if (ClientEvents.loggedOut) {
      ClientEvents.loggedOut(function (event) {
        mg = null
        result = null
        mouseHoldBtn[0] = false
        mouseHoldBtn[1] = false
        spaceHoldDown = false
        jumpLatchOn = false
      })
    }
  } catch (eOut) {}

  // ══════════════════════════════════════════════════════════════
  // 3) 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
  }
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      var w = Number(font.width(str))
      if (isFinite(w) && w > 0) return w
    } catch (e1) {}
    return str.length * 6
  }
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(cx - tw(font, s) / 2), y, color, shadow)
  }
  function drawScaledCentered(g, font, text, cx, y, col, scale, maxW, shadow) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale)
    if (!(sc > 0)) sc = 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    var sh = (shadow === undefined || shadow === null) ? true : !!shadow
    var cxi = Math.round(cx)
    var yi = Math.round(y)
    if (Math.abs(sc - 1) < 0.01) {
      drawStr(g, font, str, Math.round(cxi - w / 2), yi, col, sh)
      return
    }
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(cxi, yi, 0)
      pose.scale(sc, sc, 1)
      drawStr(g, font, str, -Math.round(w / 2), 0, col, sh)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawStr(g, font, str, Math.round(cxi - (w * sc) / 2), yi, col, sh)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }
  function fadeColor(c, a) {
    if (a >= 1) return c | 0
    if (a <= 0) return 0
    var al = Math.floor(((c >>> 24) & 0xFF) * a + 0.5)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return (((al << 24) | (c & 0x00FFFFFF)) | 0)
  }
  // ── v3 PNG 텍스처 도우미 (Appraise_Client · RpgHud_Client 와 같은 blit 패턴) ─────
  //   NeoForge 1.21.1 RenderGuiEvent$Post 는 앞선 GUI 레이어가 남긴 GL 상태를 물려받아 GL_BLEND 가 꺼져
  //   있을 수 있다 → blit 마다 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,alpha) 를 명시하고
  //   끝나면 원래 셰이더 색으로 되돌린다. (RpgHud_Client_v1.js 1.5.39 인게임 사고 · 같은 방어)
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var TEX_BASE = 'kubejs:textures/gui/fishing_v3/'
  var TEX_FILE = {
    track: 'bar_track_capsule.png',
    fillEmerald: 'bar_fill_emerald.png',
    fillCoral: 'bar_fill_coral.png',
    zoneCapLG: 'zone_cap_left_gold.png',
    zoneMidG: 'zone_mid_gold.png',
    zoneCapRG: 'zone_cap_right_gold.png',
    zoneCapLC: 'zone_cap_left_coral.png',
    zoneMidC: 'zone_mid_coral.png',
    zoneCapRC: 'zone_cap_right_coral.png',
    needleW: 'needle_white.png',
    needleC: 'needle_coral.png',
    medBase: 'medallion_base.png',
    medTrack: 'medallion_arc_track.png',
    atlasGold: 'medallion_arc_atlas_gold.png',
    atlasCoral: 'medallion_arc_atlas_coral.png',
    hook: 'hook_icon.png'
  }
  var TEX_PX = {
    track: [384, 128], fillEmerald: [384, 128], fillCoral: [384, 128],
    zoneCapLG: [128, 128], zoneMidG: [64, 128], zoneCapRG: [128, 128],
    zoneCapLC: [128, 128], zoneMidC: [64, 128], zoneCapRC: [128, 128],
    needleW: [96, 168], needleC: [96, 168],
    medBase: [256, 256], medTrack: [128, 128], atlasGold: [1024, 1024], atlasCoral: [1024, 1024], hook: [128, 128]
  }
  var texRLs = {}
  var texOK = {}
  var texRetryAt = {}
  var blendErrLogged = false
  function blendBegin(alpha) {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (e0) { prev = null }
    try { RenderSysCls.enableBlend() } catch (e1) { if (!blendErrLogged) { blendErrLogged = true; try { console.error(TAG + 'blend: ' + e1) } catch (e0b) {} } }
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
    var a = Number(alpha)
    if (!(a >= 0)) a = 1
    if (a > 1) a = 1
    try { RenderSysCls.setShaderColor(1, 1, 1, a) } catch (e3) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    if (prev && prev.length >= 4) {
      try { RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3]) } catch (e0) {}
    } else {
      try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (e1) {}
    }
    try { RenderSysCls.enableBlend() } catch (e2) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e3) {}
  }
  function texRL(name) {
    try {
      if (texRLs[name] !== undefined) return texRLs[name]
      var file = TEX_FILE[name]
      if (!file || !McRL) return null
      var rl = null
      if (typeof McRL.parse === 'function') rl = McRL.parse(TEX_BASE + file)
      else rl = new McRL(TEX_BASE + file)
      texRLs[name] = rl
      return rl
    } catch (e) { return null }
  }
  function texReady(name) {
    if (texOK[name] === true) return true
    if (texOK[name] === false) {
      if (Date.now() - (texRetryAt[name] || 0) < 5000) return false
    }
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texOK[name] = ok
    if (!ok) texRetryAt[name] = Date.now()
    return ok
  }
  // blit 한 조각 — x,y,w,h 는 GUI 픽셀(정수로 반올림), u,v,uw,vh 는 원본 텍스처 픽셀
  function blitUV(g, name, x, y, w, h, u, v, uw, vh, alpha) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    var px = TEX_PX[name]
    if (!rl || !px) return false
    var x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(w), h0 = Math.round(h)
    if (!(w0 > 0)) w0 = 1
    if (!(h0 > 0)) h0 = 1
    var prev = blendBegin(alpha === undefined ? 1 : alpha)
    var ok = false
    try {
      try { g.blit(rl, x0, y0, w0, h0, u, v, uw, vh, px[0], px[1]); ok = true } catch (e1) {}
    } finally { blendEnd(prev) }
    return ok
  }
  function blitTex(g, name, x, y, w, h, alpha) {
    var px = TEX_PX[name]
    if (!px) return false
    return blitUV(g, name, x, y, w, h, 0, 0, px[0], px[1], alpha)
  }
  // 가로 3-슬라이스 — 양끝 캡은 비율 유지, 가운데만 늘린다. 조각끼리 정수 경계를 공유해 1px 틈이 없다.
  function blit3(g, name, x, y, w, h, capLs, capRs, capLd, capRd, alpha) {
    if (!(w > 0) || !(h > 0)) return false
    var px = TEX_PX[name]
    if (!px) return false
    var tw = px[0], th = px[1]
    if (w <= capLd + capRd + 0.5) return blitTex(g, name, x, y, w, h, alpha)
    var x0 = Math.round(x), x3 = Math.round(x + w)
    var x1 = Math.round(x + capLd), x2 = Math.round(x + w - capRd)
    if (x1 <= x0) x1 = x0 + 1
    if (x2 >= x3) x2 = x3 - 1
    if (x2 < x1) x2 = x1
    var okA = blitUV(g, name, x0, y, x1 - x0, h, 0, 0, capLs, th, alpha)
    var okB = true
    if (x2 > x1) okB = blitUV(g, name, x1, y, x2 - x1, h, capLs, 0, tw - capLs - capRs, th, alpha)
    var okC = blitUV(g, name, x2, y, x3 - x2, h, tw - capRs, 0, capRs, th, alpha)
    return okA && okB && okC
  }
  // 타겟 존 — <> 캡 + 가운데선 3분할. 좁은 존은 캡을 비율 유지하며 압축한다(cap = zw×0.42).
  function blitZoneV3(g, zoneTag, zx, zw, top, txH, barH, alpha) {
    if (!(zw > 0)) return false
    var capZ = barH * 1.5
    var capUse = zw >= capZ * 2.05 ? capZ : zw * 0.42
    if (capUse > zw / 2) capUse = zw / 2
    var x0 = Math.round(zx), x3 = Math.round(zx + zw)
    if (x3 - x0 < 2) return false
    var x1 = Math.round(zx + capUse), x2 = Math.round(zx + zw - capUse)
    if (x1 <= x0) x1 = x0 + 1
    if (x2 >= x3) x2 = x3 - 1
    if (x2 < x1) x2 = x1
    var okL = blitUV(g, 'zoneCapL' + zoneTag, x0, top, x1 - x0, txH, 0, 0, 128, 128, alpha)
    var okM = true
    if (x2 > x1) okM = blitUV(g, 'zoneMid' + zoneTag, x1, top, x2 - x1, txH, 0, 0, 64, 128, alpha)
    var okR = blitUV(g, 'zoneCapR' + zoneTag, x2, top, x3 - x2, txH, 0, 0, 128, 128, alpha)
    return okL && okM && okR
  }
  var GUIDE_CORAL = (0xFFFF9688 | 0)
  var V3_LABEL_COL = {
    common: (0xFFFFFFFF | 0),
    uncommon: (0xFF8CF0B4 | 0),
    rare: (0xFF7CD8FF | 0),
    legendary: (0xFFFFD257 | 0),
    mythic: (0xFFF2A6FF | 0)
  }
  function v3LabelColor(id) {
    var c = V3_LABEL_COL[id]
    return c === undefined ? V3_LABEL_COL.common : c
  }
  function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v) }
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x1) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0, sh = 0
    try {
      var win = mc.getWindow()
      if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
    } catch (e1) { sw = 0; sh = 0 }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        if (mc.screen) {
          if (!(sw > 0)) sw = Number(mc.screen.width)
          if (!(sh > 0)) sh = Number(mc.screen.height)
        }
      } catch (e2) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  var PANEL_BOTTOM = 90

  function drawPanel(g, x, y, w, h, accent, flashCol, flashOn, alpha) {
    var a = alpha === undefined ? 1 : alpha
    fillRect(g, x + 1, y + 1, w, h, fadeColor(C.shadow, a))
    fillRect(g, x, y, w, h, fadeColor(C.bg, a))
    fillRect(g, x + 1, y + 1, w - 2, h - 2, fadeColor(C.bgHi, a * 0.55))
    var bcol = fadeColor(flashOn ? flashCol : C.border, a)
    fillRect(g, x, y, w, 1, bcol)
    fillRect(g, x, y + h - 1, w, 1, fadeColor(flashOn ? flashCol : C.borderDk, a))
    fillRect(g, x, y, 1, h, bcol)
    fillRect(g, x + w - 1, y, 1, h, fadeColor(flashOn ? flashCol : C.borderDk, a))
    fillRect(g, x + 1, y + 1, 3, h - 2, fadeColor(accent, a))
    fillRect(g, x + 1, y + 1, 1, h - 2, fadeColor(C.borderHi, a * 0.6))
    fillRect(g, x + 5, y + 1, w - 8, 1, fadeColor(C.borderHi, a * 0.35))
  }

  // ── 원신풍 v3 미니게임 — 창 없이 캡슐 게이지 · 금빛 <> 존 · 흰 바늘 · 메달리온 아크 ──────────
  //   시안(fish_v3_work/art/render_v3.py)과 같은 비례 레이아웃(854×480 기준):
  //   barW=round(sw×0.478) · barH=max(10,round(sh×0.027)) · barCy=round(sh×0.471) · barX=(sw-barW)/2
  //   메달리온 D=round(sh×0.105) · medCy=round(sh×0.571) · 라벨 y=sh×0.369 · 안내 y=sh×0.641
  //   그리기 순서: track → fill(왼쪽 끝~커서) → zone(capL/mid/capR) → needle → medallion(base→track→atlas→hook) → 라벨 → 안내
  //   유지=금빛 존·아크 + 흰 바늘 + 에메랄드 필 / 이탈=코랄 톤 / 준비(0.6초)=라벨 72%·안내 '곧 입질이 시작됩니다...'
  function drawMinigame(g, font, sw, sh, now) {
    var m = mg
    if (!m || !m.roundActive || !m.sim || !m.params) return
    // 렌더 프레임 dt 물리 스텝 — 커서·존·진행도가 화면 주사율대로 갱신된다(60~240fps)
    stepSim(now)
    if (!texReady('track') || !texReady('medBase')) { drawMinigameFallback(g, font, sw, sh, now); return }
    var sim = m.sim
    var inside = !!sim.inside
    var elapsed = now - m.roundStartAt
    var preparing = elapsed < 0
    var flashing = now < m.flashUntil

    var barW = clampNum(Math.round(sw * 0.478), 200, 480)
    var barH = Math.max(10, Math.round(sh * 0.027))
    var barX = Math.round((sw - barW) / 2)
    var barCy = Math.round(sh * 0.471)
    var medD = Math.max(16, Math.round(sh * 0.105))
    var medCy = Math.round(sh * 0.571)
    var top = barCy - barH
    var txH = barH * 2
    var calm = inside || preparing
    var zoneTag = calm ? 'G' : 'C'

    // 1) 캡슐 트랙 (3-슬라이스 · 128px 텍스처 = 캡슐 64px 밴드 → 표시 높이 2×barH)
    blit3(g, 'track', barX, top, barW, txH, 48, 48, barH * 0.75, barH * 0.75)

    // 2) 커서까지 채워지는 필 — 왼쪽 끝~커서 (유지=에메랄드 / 이탈=코랄)
    //    2026-12-26 형락님: "뒤에 초록색이랑 줄이랑 위치안맞음" — 필 우측 끝선 = 바늘 정중앙(fx)에 정확히 맞춘다.
    //      이전 코드는 fw = fx - barX + barH*0.35 로 필이 바늘보다 0.35·barH(≈4~6px) 오른쪽까지 넘어왔다.
    //      bar_fill_emerald/coral.png 는 우측 끝이 평평한(둥근 캡 없는) 텍스처라 여유가 필요 없다.
    //      필도 바늘과 같은 서브픽셀(소수 px)을 pose 이동으로 반영해 우측 끝선이 fx 와 정확히 일치한다.
    var fx = barX + F.clamp01(sim.x) * barW
    var fw = fx - barX
    if (fw > barH * 1.4) {
      var fillW = Math.floor(fw)
      var fillFrac = fw - fillW
      var fPose = null
      var fPushed = false
      try {
        fPose = g.pose()
        fPose.pushPose()
        fPushed = true
        fPose.translate(fillFrac, 0, 0)
        blit3(g, calm ? 'fillEmerald' : 'fillCoral', barX, top, fillW, txH, 48, 16, barH * 0.75, barH * 0.25)
      } catch (eFill) {
        if (fPushed) { try { fPose.popPose() } catch (eF0) {}; fPushed = false }
        blit3(g, calm ? 'fillEmerald' : 'fillCoral', barX, top, fw, txH, 48, 16, barH * 0.75, barH * 0.25)
      } finally {
        if (fPushed) { try { fPose.popPose() } catch (eF1) {} }
      }
    }

    // 3) 타겟 존 — 금빛 <> 괄호 + 에메랄드 틴트 (이탈·코랄은 코랄 세트)
    var halfEff = sim.halfEff
    var zx = barX + (sim.zone - halfEff) * barW
    var zw = Math.max(barH * 1.1, 2 * halfEff * barW)
    blitZoneV3(g, zoneTag, zx, zw, top, txH, barH, 1)

    // 4) 바늘 (유지=흰색 / 이탈=코랄) — 소수 픽셀을 pose 이동으로 반영해 서브픽셀 부드럽게
    //    폭을 정수 픽셀로 고정(nwI)하고 중심을 fx 에 두어, 텍스처 중앙(48/96) = 사각형 중심 = fx (오차 0px).
    //    (전에는 round(nw) 반올림 때문에 바늘 중심이 fx 에서 최대 0.25px 어긋났다.)
    var needleName = calm ? 'needleW' : 'needleC'
    var nh = barH * (168 / 64)
    var nw = nh * (96 / 168)
    var nwI = Math.max(2, Math.round(nw))
    var nhI = Math.round(nh)
    var nx = fx - nwI / 2
    var ny = barCy - nh / 2
    var nxi = Math.floor(nx)
    var nFrac = nx - nxi
    var nAlpha = preparing ? 0.82 : 1
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(nFrac, 0, 0)
      blitTex(g, needleName, nxi, ny, nwI, nhI, nAlpha)
    } catch (eNeedle) {
      if (pushed) { try { pose.popPose() } catch (eN0) {}; pushed = false }
      blitTex(g, needleName, nx, ny, nwI, nhI, nAlpha)
    } finally {
      if (pushed) { try { pose.popPose() } catch (eN1) {} }
    }

    // 5) 하단 메달리온 — 원판 · 아크 트랙 · 진행 아크(8×8 아틀라스 60프레임 = 6°씩) · 낚시바늘 아이콘
    var medX = Math.round(sw / 2 - medD / 2)
    var medY = Math.round(medCy - medD / 2)
    blitTex(g, 'medBase', medX, medY, medD, medD, 1)
    blitTex(g, 'medTrack', medX, medY, medD, medD, 1)
    var frame = Math.round(F.clamp01(sim.progress) * 60)
    if (frame < 0) frame = 0
    if (frame > 60) frame = 60
    var au = (frame % 8) * 128
    var av = Math.floor(frame / 8) * 128
    blitUV(g, calm ? 'atlasGold' : 'atlasCoral', medX, medY, medD, medD, au, av, 128, 128, 1)
    blitTex(g, 'hook', medX, medY, medD, medD, 1)

    // 6) 등급 라벨 1줄 — 2026-12-26 형락님: '일반/고급/… 입질!' 문구 제거(등급 색·아크·게이지는 유지)

    // 7) 최하단 안내 1줄 — 피드백(0.26~0.30초)은 이 슬롯을 잠깐 대체한다(줄 추가 없음)
    var guideText = '초록 구간 안에 바늘을 유지하세요'
    var guideCol = C.cream
    if (flashing && m.flashText) {
      guideText = m.flashText
      guideCol = m.flashKind === 'good' ? C.goldHi : GUIDE_CORAL
    } else if (preparing) {
      guideText = '곧 입질이 시작됩니다...'
    } else if (!inside) {
      guideText = '이탈! 초록 구간으로 바늘을 되돌리세요'
      guideCol = GUIDE_CORAL
    }
    var guideScale = clampNum(sh * 0.0031, 0.9, 1.6)
    drawScaledCentered(g, font, guideText, sw / 2, Math.round(sh * 0.641), guideCol, guideScale, Math.min(sw - 16, barW + 160), true)
  }

  // PNG 텍스처를 못 읽으면(리소스 누락 등) 미니게임이 보이지 않게 죽지 않도록 단순 도형 HUD 로 대체한다.
  function drawMinigameFallback(g, font, sw, sh, now) {
    var m = mg
    if (!m || !m.sim || !m.params) return
    var sim = m.sim
    var inside = !!sim.inside
    var elapsed = now - m.roundStartAt
    var preparing = elapsed < 0
    var flashing = now < m.flashUntil
    var w = clampNum(Math.round(sw * 0.478), 200, 340)
    var x = Math.round((sw - w) / 2)
    var barCy = Math.round(sh * 0.471)
    var barH = 12
    var barY = barCy - Math.round(barH / 2)
    fillRect(g, x - 1, barY - 1, w + 2, barH + 2, (0xAA0E1418 | 0))
    fillRect(g, x, barY, w, barH, (0xCC1B2A30 | 0))
    var halfEff = sim.halfEff
    var zx = Math.round(x + (sim.zone - halfEff) * w)
    var zw = Math.max(4, Math.round(halfEff * 2 * w))
    var zcol = (inside || preparing) ? (0xFFFFD94A | 0) : (0xFFFF7A7A | 0)
    fillRect(g, zx, barY, zw, barH, fadeColor(zcol, 0.32))
    var cx = Math.round(x + F.clamp01(sim.x) * w)
    fillRect(g, cx - 1, barY - 5, 3, barH + 10, (inside || preparing) ? (0xFFFFFFFF | 0) : (0xFFFF9A8A | 0))
    fillRect(g, x, barY + barH + 4, w, 3, (0x88000000 | 0))
    fillRect(g, x, barY + barH + 4, Math.round(w * F.clamp01(sim.progress)), 3, inside ? C.greenHi : C.red)
    // 2026-12-26 형락님 — 등급 '… 입질!' 라벨 제거(게이지·등급 색은 유지)
    var msg = '초록 구간 안에 바늘을 유지하세요'
    var mcol = C.cream
    if (flashing && m.flashText) { msg = m.flashText; mcol = m.flashKind === 'good' ? C.goldHi : GUIDE_CORAL }
    else if (preparing) { msg = '곧 입질이 시작됩니다...' }
    else if (!inside) { msg = '이탈! 초록 구간으로 바늘을 되돌리세요'; mcol = GUIDE_CORAL }
    drawScaledCentered(g, font, msg, sw / 2, Math.round(sh * 0.641), mcol, 1.0, Math.min(sw - 16, w + 120), true)
  }

  function tierLabel(tier) {
    if (tier === 'whale') return ' [월척]'
    if (tier === 'big') return ' [대어]'
    return ''
  }

  function drawResult(g, font, sw, sh, now) {
    var r = result
    if (!r) return
    if (now > r.hideAt) { result = null; return }
    var left = r.hideAt - now
    var a = left < 350 ? left / 350 : 1
    if (a < 0) a = 0
    var isFail = r.outcome === 'fail'
    var isPerfect = r.outcome === 'perfect'
    var accent = isFail ? C.greyDk : (isPerfect ? C.gold : gradeColor(r.gradeId))
    var w = Math.min(244, Math.max(150, Math.round(sw - 10)))
    var h = 78
    var x = Math.round((sw - w) / 2)
    var y = Math.round(sh - PANEL_BOTTOM - h)
    drawPanel(g, x, y, w, h, accent, isPerfect ? C.gold : (isFail ? C.red : 0), isPerfect || isFail, a)
    var cx = x + w / 2

    if (isFail) {
      drawScaledCentered(g, font, '아쉽게도 놓쳤어요...', cx, y + 7, fadeColor(C.redHi, a), 1.0, w - 18)
      var detail = r.reasonText ? r.reasonText : '물고기가 도망갔어요.'
      drawScaledCentered(g, font, detail, cx, y + 26, fadeColor(C.creamDim, a), 0.82, w - 18)
      drawScaledCentered(g, font, '다시 던져 다음 입질을 기다려 보세요.', cx, y + 46, fadeColor(C.grey, a), 0.8, w - 18)
      return
    }

    var head = isPerfect ? '★ 완벽 포획! ★' : '포획 성공!'
    drawScaledCentered(g, font, head, cx, y + 5, fadeColor(isPerfect ? C.goldHi : C.greenHi, a), 1.0, w - 18)

    var gcolor = gradeColor(r.gradeId)
    var fishLine = (r.fishName || '물고기') + tierLabel(r.tier)
    drawScaledCentered(g, font, fishLine, cx, y + 20, fadeColor(gcolor, a), 0.95, w - 18)

    var statLine = F.fmt1(r.sizeCm) + ' cm  ·  ' + F.fmt2(r.weightKg) + ' kg  ·  ' + F.comma(r.price) + '원'
    drawScaledCentered(g, font, statLine, cx, y + 36, fadeColor(C.cream, a), 0.9, w - 18)

    var extra = ''
    if (r.record) extra += '★ 개인 최고 기록' + (r.first ? ' · 도감 첫 등록' : ' 갱신')
    if (isPerfect) extra += (extra ? '  ·  ' : '') + '완벽 보너스 +15%'
    if (extra) drawScaledCentered(g, font, extra, cx, y + 51, fadeColor(r.record ? C.gold : C.goldHi, a), 0.8, w - 18)

    var ex2 = ''
    if (r.worldRecord) ex2 += '🏆 서버 최고 기록 ' + F.fmt1(r.worldSize) + 'cm!'
    if (r.firstBonus > 0) ex2 += (ex2 ? '  ' : '') + '🎁 첫 등록 +' + F.comma(r.firstBonus) + '원'
    if (r.completed) ex2 += (ex2 ? '  ' : '') + ('🎉 ' + F.FISH.length + '종 완성! +') + F.comma(r.completePaid) + '원'
    if (ex2) drawScaledCentered(g, font, ex2, cx, y + 63, fadeColor(C.goldHi, a), 0.8, w - 18)
  }

  // ══════════════════════════════════════════════════════════════
  // 3.5) 낚시대회 실시간 현황판 HUD (2026-12-26 형락님) — 대회 진행 중일 때만 화면 오른쪽에 카드
  //      서버 fishing:contest_hud 패킷(1초마다 · 시작/기록 갱신/종료 시) → 제목·모드·남은 시간·TOP 5·내 순위
  // ══════════════════════════════════════════════════════════════
  var contestHud = { active: false, mode: 'weight', label: '', remainMs: 0, at: 0, rows: [], total: 0, myRank: 0, myCount: 0, myText: '' }
  function onContestHudPacket(event) {
    var d = eventData(event)
    if (!d) return
    if (!dNum(d, 'active', 0)) { contestHud.active = false; contestHud.rows = []; return }
    contestHud.active = true
    contestHud.mode = dStr(d, 'mode', 'weight')
    contestHud.label = dStr(d, 'label', '')
    contestHud.remainMs = dNum(d, 'remainMs', 0)
    contestHud.at = Date.now()
    var rows = []
    var lines = String(dStr(d, 'rows', '')).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i] || '')
      if (!ln) continue
      var pp = ln.split('|')
      if (pp.length < 3) continue
      rows.push({ rank: Math.floor(Number(pp[0]) || (i + 1)), name: String(pp[1] || ''), value: String(pp[2] || ''), fish: String(pp[3] || ''), count: Math.floor(Number(pp[4]) || 0) })
    }
    contestHud.rows = rows
    contestHud.total = Math.floor(dNum(d, 'total', rows.length))
    contestHud.myRank = Math.floor(dNum(d, 'myRank', 0))
    contestHud.myCount = Math.floor(dNum(d, 'myCount', 0))
    contestHud.myText = dStr(d, 'myText', '')
  }
  // 둥근 사각형 — 모서리 픽셀 계단 근사 (fillRect 만 사용)
  function fillRoundCard(g, x, y, w, h, col, r) {
    var rr = Math.floor(Math.min(Number(r) || 4, Math.min(w, h) / 2))
    if (!(rr > 0)) { fillRect(g, x, y, w, h, col); return }
    for (var i = 0; i < rr; i++) {
      var dy = rr - i - 0.5
      var cut = rr - Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)) + 0.5)
      if (cut < 0) cut = 0
      if (cut > rr) cut = rr
      fillRect(g, x + cut, y + i, w - cut * 2, 1, col)
      fillRect(g, x + cut, y + h - 1 - i, w - cut * 2, 1, col)
    }
    fillRect(g, x, y + rr, w, h - rr * 2, col)
  }
  function contestTimeText(ms) {
    var t = Math.max(0, Math.floor(Number(ms) / 1000))
    var m = Math.floor(t / 60)
    var s2 = t % 60
    return (m < 10 ? '0' : '') + String(m) + ':' + (s2 < 10 ? '0' : '') + String(s2)
  }
  function drawScaledRight(g, font, text, rightX, y, scale, col, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale) || 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    drawScaledLeft(g, font, str, rightX - Math.round(w * sc), y, sc, col, maxW > 0 ? maxW : 9999)
  }
  function drawContestHud(g, font, sw, sh, now) {
    if (!contestHud.active) return
    var rem = contestHud.remainMs - (now - contestHud.at)
    if (rem < 0) rem = 0
    var rows = contestHud.rows || []
    var HP = 6, ROWH = 11, W = 150
    var nRow = rows.length > 0 ? rows.length : 1
    var bodyH = 32 + nRow * ROWH
    var H = bodyH + 6 + 11 + HP
    var x = sw - W - 6
    if (x < 4) x = 4
    var y = Math.round(sh * 0.10)
    if (y < 4) y = 4
    if (y + H > sh - 4) y = Math.max(4, sh - 4 - H)
    // 그림자 · 금빛 얇은 테두리 · 다크 반투명 바탕 (둥근 카드)
    fillRoundCard(g, x + 1, y + 1, W, H, (0x55000000 | 0), 5)
    fillRoundCard(g, x, y, W, H, (0xCCB8963C | 0), 5)
    fillRoundCard(g, x + 1, y + 1, W - 2, H - 2, (0xD80E1418 | 0), 4)
    // 제목 줄 — 🏆 낚시대회  +  남은 시간 MM:SS (오른쪽 정렬)
    var tt = contestTimeText(rem)
    var twTime = tw(font, tt)
    var titleMax = W - HP * 2 - twTime - 4
    drawScaledLeft(g, font, '🏆 낚시대회', x + HP, y + 5, 1.0, (0xFFFFE58A | 0), titleMax)
    drawStr(g, font, tt, x + W - HP - twTime, y + 5, rem <= 60000 ? (0xFFFF9A8A | 0) : (0xFFF4F1EA | 0), true)
    // 모드 (총합 무게 / 단일 최대 크기)
    var modeTxt = contestHud.label || (contestHud.mode === 'size' ? '단일 최대 크기' : '총합 무게')
    drawScaledLeft(g, font, modeTxt, x + HP, y + 16, 1.0, (0xFFC9C2B2 | 0), W - HP * 2)
    fillRect(g, x + HP, y + 28, W - HP * 2, 1, (0x55A8B8C8 | 0))
    // TOP 5
    var ry = y + 32
    if (!rows.length) {
      drawScaledLeft(g, font, '아직 기록이 없습니다', x + HP, ry, 1.0, (0xFF8A92A0 | 0), W - HP * 2)
    } else {
      for (var i = 0; i < rows.length && i < 5; i++) {
        var r = rows[i]
        var rankCol = r.rank === 1 ? (0xFFFFD86B | 0) : (r.rank === 2 ? (0xFFD8DEE8 | 0) : (r.rank === 3 ? (0xFFE0A864 | 0) : (0xFFA8B0BC | 0)))
        drawStr(g, font, String(r.rank) + '.', x + HP, ry, rankCol, true)
        var valW = 52
        var nameX = x + HP + 13
        var nameMax = W - HP * 2 - 13 - valW - 4
        drawScaledLeft(g, font, r.name, nameX, ry, 1.0, r.rank === 1 ? (0xFFFFF4CC | 0) : (0xFFF4F1EA | 0), nameMax)
        drawScaledRight(g, font, r.value, x + W - HP, ry, 1.0, (0xFF9CE8F0 | 0), valW)
        ry += ROWH
      }
    }
    // 구분선 + 내 순위 1줄 (TOP 5 밖이면 내 순위·기록)
    fillRect(g, x + HP, bodyH + 2, W - HP * 2, 1, (0x55A8B8C8 | 0))
    var footTxt, footCol
    if (contestHud.myRank >= 1 && contestHud.myRank <= 5) {
      footTxt = '내 순위 ' + contestHud.myRank + '위 · ' + contestHud.myText + ' (' + contestHud.myCount + '마리)'
      footCol = (0xFFFFE58A | 0)
    } else if (contestHud.myRank > 5) {
      footTxt = '내 순위 ' + contestHud.myRank + '위 · ' + contestHud.myText + ' (' + contestHud.myCount + '마리)'
      footCol = (0xFF9CE8F0 | 0)
    } else {
      footTxt = '내 기록 없음'
      footCol = (0xFF8A92A0 | 0)
    }
    drawScaledLeft(g, font, footTxt, x + HP, bodyH + 7, 1.0, footCol, W - HP * 2)
  }

  function onHud(event) {
    if (!mc.player) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var g = evGui(event)
    if (!g) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var now = Date.now()
    var size = screenSize()
    if (mg) drawMinigame(g, font, size.w, size.h, now)
    if (result) drawResult(g, font, size.w, size.h, now)
    if (contestHud.active) drawContestHud(g, font, size.w, size.h, now)
  }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      safe('hud_post', function () { onHud(event) })
    })
  } catch (eHud1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        safe('hud_post', function () { onHud(event) })
      })
    } catch (eHud2) { logOnce('hud_reg', eHud2) }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 패킷 수신 등록
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH_START, function (event) { safe('pkt_start', function () { onStartPacket(event) }) })
    NetworkEvents.dataReceived(CH_ROUND, function (event) { safe('pkt_round', function () { onRoundPacket(event) }) })
    NetworkEvents.dataReceived(CH_STATE, function (event) { safe('pkt_state', function () { onStatePacket(event) }) })
    NetworkEvents.dataReceived(CH_FEEDBACK, function (event) { safe('pkt_feedback', function () { onFeedbackPacket(event) }) })
    NetworkEvents.dataReceived(CH_RESULT, function (event) { safe('pkt_result', function () { onResultPacket(event) }) })
  } catch (eNet) { logOnce('net_reg', eNet) }

  // ══════════════════════════════════════════════════════════════
  // 5) 툴팁 — 물고기 · 미끼 · 커스텀 낚싯대
  // ══════════════════════════════════════════════════════════════
  var FJ = { dc: null }
  function fishTagOf(stack) {
    if (!stack) return null
    try {
      if (!FJ.dc) FJ.dc = Java.loadClass('net.minecraft.core.component.DataComponents')
      if (FJ.dc) {
        var cd = stack.get(FJ.dc.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') { var t = cd.copyTag(); if (t) return t }
          if (cd.tag) return cd.tag
        }
      }
    } catch (e1) {}
    try {
      var n = stack.nbt
      if (n) return (typeof n.copy === 'function') ? n.copy() : n
    } catch (e2) {}
    return null
  }
  function compsTextOf(stack) {
    var s = ''
    try {
      var v = stack.componentString
      if (typeof v === 'function') { try { v = v() } catch (e1) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e2) {}
    if (!s || s === '[]') {
      try {
        var t = String(stack.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }
  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return NaN
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '.' || ch === '+' || ch === 'd' || ch === 'f') { out += ch; j++ }
      else break
    }
    var m = /-?\d+(\.\d+)?/.exec(out)
    if (!m) return NaN
    var n = Number(m[0])
    return isFinite(n) ? n : NaN
  }
  function stackCountOf(stack) {
    if (!stack) return 0
    try { if (typeof stack.getCount === 'function') return Math.floor(Number(stack.getCount())) } catch (e1) {}
    try { if (stack.count !== undefined) return Math.floor(Number(stack.count)) } catch (e2) {}
    return 1
  }
  function readFishFromStack(stack, fish) {
    var tag = fishTagOf(stack)
    var cm = NaN, kg = NaN, perfect = false, record = false
    if (tag) {
      try { cm = Number(tag.getDouble('fish_size')) } catch (e1) {}
      try { kg = Number(tag.getDouble('fish_weight')) } catch (e2) {}
      try { perfect = Number(tag.getInt('fish_perfect')) > 0 } catch (e3) {}
      try { record = Number(tag.getInt('fish_record')) > 0 } catch (e4) {}
    }
    if (!isFinite(cm) || !isFinite(kg) || cm <= 0 || kg <= 0) {
      var txt = compsTextOf(stack)
      if (txt.indexOf('fish_size') >= 0) {
        cm = numInText(txt, 'fish_size')
        kg = numInText(txt, 'fish_weight')
        var pf = numInText(txt, 'fish_perfect')
        var rc = numInText(txt, 'fish_record')
        perfect = isFinite(pf) && pf > 0
        record = isFinite(rc) && rc > 0
      } else {
        return null
      }
    }
    if (!isFinite(cm) || !isFinite(kg) || cm <= 0 || kg <= 0) return null
    var c2 = F.clamp(cm, fish.sizeMin, fish.sizeMax)
    var k2 = F.clamp(kg, fish.weightMin, fish.weightMax)
    return {
      sizeCm: c2,
      weightKg: k2,
      tier: F.tierOfRatios(F.sizeRatioOf(fish, c2), F.weightRatioOf(fish, k2)),
      price: F.priceOf(fish, c2, k2),
      perfect: perfect,
      record: record
    }
  }
  function addLines(list, lines) {
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i])
      try { list.add(Text.of(line)) } catch (eAdd) {
        try { list.add(line) } catch (eAdd2) {}
      }
    }
  }
  function onItemTooltip(event) {
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e1) {}
    var id = ''
    try { id = String(st.id) } catch (e2) { id = '' }
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e3) { list = null }
    if (!list) return
    var bait = F.baitOf(id)
    if (bait) {
      addLines(list, F.baitTooltipLines(bait, stackCountOf(st)))
      return
    }
    var rod = F.rodOf(id)
    if (rod && rod.level > 0) {
      addLines(list, F.rodTooltipLines(rod))
      return
    }
    var fish = F.fishOf(id)
    if (!fish) return
    var data = readFishFromStack(st, fish)
    addLines(list, F.tooltipLines(fish, data || {}))
  }
  try {
    NativeEvents.onEvent('high', 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', function (event) {
      safe('tooltip', function () { onItemTooltip(event) })
    })
  } catch (eTT1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', function (event) {
        safe('tooltip', function () { onItemTooltip(event) })
      })
    } catch (eTT2) { logOnce('tooltip_reg', eTT2) }
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 낚시 창 (탭 3개: 판매 · 도감 · 미끼·낚싯대 상점) — 다크 베이지 & 올리브 양식
  // ══════════════════════════════════════════════════════════════
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (eScr0) { McScreen = null }
  var PC = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0), inkGold: (0xFF6E5A2C | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0), offwhite: (0xFFF4F1EA | 0),
    cream: (0xFFFFF9EC | 0), sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0), wash: (0x1F506B3E | 0), washHi: (0x2E506B3E | 0),
    red: (0xFFA1453C | 0), gold: (0xFF8A6A22 | 0), shadow: (0x66000000 | 0), shade: (0x22000000 | 0),
    water: (0xFF33616B | 0), waterDk: (0xFF234750 | 0)
  }
  var WIN_W = 536   // 2026-12-26 — 4탭(물고기 판매 · 낚시 상점 · 낚싯대 커스텀 · 낚시 도감) + 우측 X 버튼
  var WIN_H = 306
  var SELL_ROWS_VISIBLE = 5
  var SELL_ROW_H = 32
  var SELL_BUSY_MS = 450

  // 화면 모드 — 2026-12-26 4탭 허브
  var mode = 'sell'   // 'sell'(물고기 판매) | 'shop'(낚시 상점) | 'rod'(낚싯대 커스텀) | 'codex'(낚시 도감)
  var sell = {
    screen: null, rows: [], count: 0, total: 0, balance: -1,
    msg: '', msgKind: '', scroll: 0, loaded: false, busyUntil: 0
  }
  var sellConfirm = null  // {kind:'slot'|'all', slot, name, count, price} 판매 확인 창
  var shop = { balance: -1, rods: {}, baits: {}, msg: '', msgKind: '', loaded: false, busyUntil: 0, scroll: 0 }
  var codex = { rows: [], discovered: 0, total: F.FISH.length, completed: 0, title: F.FISHING.completeTitle, rewardMoney: F.FISHING.completeMoney, rewardBait: F.FISHING.completeGoldenBait, loaded: false, busyUntil: 0, msg: '' }
  var codexFilter = 'all'   // 'all' | 등급 id — 낚시 도감 등급 필터 칩
  var rodUi = { equip: '', baits: {}, rods: {}, balance: -1, msg: '', msgKind: '', loaded: false, busyUntil: 0 }   // 낚싯대 커스텀 탭 상태

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function sellMaxScroll() {
    var m = sell.rows.length - SELL_ROWS_VISIBLE
    return m > 0 ? m : 0
  }
  function gradeChipColors(gid) {
    if (gid === 'uncommon') return { bg: (0xFF4E7A45 | 0), fg: (0xFFFFF9EC | 0) }
    if (gid === 'rare') return { bg: (0xFF336E7A | 0), fg: (0xFFFFF9EC | 0) }
    if (gid === 'legendary') return { bg: (0xFF8A6A22 | 0), fg: (0xFFFFF2B0 | 0) }
    if (gid === 'mythic') return { bg: (0xFF6B4187 | 0), fg: (0xFFFFE6FF | 0) }
    return { bg: (0xFF9C927E | 0), fg: (0xFFFFF9EC | 0) }
  }
  // 미니게임 실제 시작(준비 1초 종료) 알림음 — 바닐라 노트블록 플링, 볼륨 0.6 → 0.25 (2026-12-26 형락님: 효과음 너무 큼)
  function playStartSound() {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.NOTE_BLOCK_PLING
      try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (eV) {}
      var inst = null
      try { inst = SSI.forUI(ev, 1.5, 0.25) } catch (e1) { inst = SSI.forUI(ev, 1.5) }
      mc.getSoundManager().play(inst)
    } catch (e2) {}
  }
  function playUiClick(pitch) {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (eV) {}
      var inst = SSI.forUI(ev, Number(pitch) || 1.0)
      mc.getSoundManager().play(inst)
    } catch (e1) {}
  }

  function parseSellRows(text) {
    var out = []
    if (!text) return out
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i])
      if (!ln) continue
      var p = ln.split('|')
      if (p.length < 8) continue
      var slot = parseInt(p[0], 10)
      var itemId = String(p[1])
      var fish = F.fishOf(itemId)
      if (!fish) continue
      var size = Number(p[2])
      var weight = Number(p[3])
      var price = Number(p[4])
      if (!isFinite(slot) || slot < 0) continue
      if (!isFinite(size) || !isFinite(weight) || !isFinite(price)) continue
      var cm = F.clamp(size, fish.sizeMin, fish.sizeMax)
      var kg = F.clamp(weight, fish.weightMin, fish.weightMax)
      var tier = String(p[5] || 'normal')
      if (tier !== 'big' && tier !== 'whale') tier = 'normal'
      out.push({
        slot: slot, itemId: itemId, fish: fish, sizeCm: cm, weightKg: kg,
        price: Math.floor(price), tier: tier, perfect: p[6] === '1', record: p[7] === '1'
      })
    }
    out.sort(function (a, b) { return a.slot - b.slot })
    return out
  }

  function onSellStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    sell.rows = parseSellRows(dStr(d, 'rows', ''))
    sell.count = Math.floor(dNum(d, 'count', sell.rows.length))
    sell.total = Math.floor(dNum(d, 'total', 0))
    sell.balance = Math.floor(dNum(d, 'balance', -1))
    var msg = dStr(d, 'msg', '')
    var kind = dStr(d, 'msgKind', '')
    if (msg) { sell.msg = msg; sell.msgKind = kind }
    sell.loaded = true
    sell.scroll = clampInt(sell.scroll, 0, sellMaxScroll())
  }
  function parseShopMap(text) {
    var out = {}
    var parts = String(text || '').split(';')
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i]).split('|')
      if (p.length < 2) continue
      out[String(p[0])] = Math.floor(Number(p[1]) || 0)
    }
    return out
  }
  function onShopStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    shop.balance = Math.floor(dNum(d, 'balance', -1))
    shop.rods = parseShopMap(dStr(d, 'rods', ''))
    shop.baits = parseShopMap(dStr(d, 'baits', ''))
    var msg = dStr(d, 'msg', '')
    var kind = dStr(d, 'msgKind', '')
    if (msg) { shop.msg = msg; shop.msgKind = kind }
    shop.loaded = true
  }
  function onCodexStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    var rows = []
    var lines = String(dStr(d, 'rows', '')).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i])
      if (!ln) continue
      var p = ln.split('|')
      if (p.length < 8) continue
      var fish = F.fishByBase(String(p[0]))
      if (!fish) continue
      rows.push({
        fish: fish,
        caught: p[1] === '1',
        count: Math.floor(Number(p[2]) || 0),
        bestSize: Number(p[3]) || 0,
        bestWeight: Number(p[4]) || 0,
        bestTier: String(p[5] || 'normal'),
        worldSize: Number(p[6]) || 0,
        worldHolder: String(p[7] || '')
      })
    }
    codex.rows = rows
    codex.discovered = Math.floor(dNum(d, 'discovered', 0))
    codex.total = Math.floor(dNum(d, 'total', F.FISH.length))
    codex.completed = dNum(d, 'completed', 0) > 0
    codex.title = dStr(d, 'title', F.FISHING.completeTitle)
    codex.rewardMoney = Math.floor(dNum(d, 'rewardMoney', F.FISHING.completeMoney))
    codex.rewardBait = Math.floor(dNum(d, 'rewardBait', F.FISHING.completeGoldenBait))
    codex.msg = dStr(d, 'msg', '')
    codex.loaded = true
  }
  function onRodStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    rodUi.equip = String(dStr(d, 'equip', ''))
    rodUi.balance = Math.floor(dNum(d, 'balance', -1))
    rodUi.rods = parseShopMap(dStr(d, 'rods', ''))
    rodUi.baits = parseShopMap(dStr(d, 'baits', ''))
    var msg = dStr(d, 'msg', '')
    var kind = dStr(d, 'msgKind', '')
    if (msg) { rodUi.msg = msg; rodUi.msgKind = kind }
    rodUi.loaded = true
  }

  function sendSellRequest() {
    try { if (mc.player) mc.player.sendData('fishing:sell_request', { open: 1 }) } catch (e1) {}
  }
  function sendShopRequest() {
    try { if (mc.player) mc.player.sendData('fishing:shop_request', { open: 1 }) } catch (e1) {}
  }
  function sendCodexRequest() {
    try { if (mc.player) mc.player.sendData('fishing:codex_request', { open: 1 }) } catch (e1) {}
  }
  function sendRodRequest() {
    try { if (mc.player) mc.player.sendData(CH_ROD_REQUEST, { open: 1 }) } catch (e1) {}
  }
  function doRodEquip(base) {
    var now = Date.now()
    if (now < rodUi.busyUntil) return false
    rodUi.busyUntil = now + 350
    playUiClick(1.15)
    try {
      mc.player.sendData(CH_ROD_EQUIP, { bait: String(base || '') })
      return true
    } catch (e1) { return false }
  }
  function doSellSlot(slot) {
    var now = Date.now()
    if (now < sell.busyUntil) return false
    sell.busyUntil = now + SELL_BUSY_MS
    playUiClick(1.2)
    try {
      mc.player.sendData('fishing:sell_slot', { slot: Math.floor(Number(slot)) })
      return true
    } catch (e1) { return false }
  }
  function askSellSlot(slot) {
    var row = null
    for (var i = 0; i < sell.rows.length; i++) if (sell.rows[i].slot === slot) { row = sell.rows[i]; break }
    if (!row) return false
    sellConfirm = { kind: 'slot', slot: slot, name: row.fish.name, count: 1, price: row.price }
    playUiClick(1.0)
    return true
  }
  function askSellAll() {
    if (!(sell.rows.length > 0)) return false
    sellConfirm = { kind: 'all', slot: -1, name: '', count: sell.count > 0 ? sell.count : sell.rows.length, price: sell.total }
    playUiClick(1.0)
    return true
  }
  function confirmSell() {
    if (!sellConfirm) return false
    var c = sellConfirm
    sellConfirm = null
    if (c.kind === 'all') return doSellAll()
    return doSellSlot(c.slot)
  }
  function cancelSellConfirm() {
    if (!sellConfirm) return false
    sellConfirm = null
    playUiClick(0.9)
    return true
  }
  function doSellAll() {
    var now = Date.now()
    if (now < sell.busyUntil) return false
    if (!(sell.rows.length > 0)) return false
    sell.busyUntil = now + SELL_BUSY_MS
    playUiClick(1.1)
    try {
      mc.player.sendData('fishing:sell_all', {})
      return true
    } catch (e1) { return false }
  }
  function doShopBuy(base, qty) {
    var now = Date.now()
    if (now < shop.busyUntil) return false
    shop.busyUntil = now + 350
    playUiClick(1.2)
    try {
      mc.player.sendData('fishing:shop_buy', { id: String(base), qty: Math.floor(Number(qty) || 1) })
      return true
    } catch (e1) { return false }
  }
  function doShopUpgrade(to) {
    var now = Date.now()
    if (now < shop.busyUntil) return false
    shop.busyUntil = now + 350
    playUiClick(1.3)
    try {
      mc.player.sendData('fishing:shop_upgrade', { to: Math.floor(Number(to) || 0) })
      return true
    } catch (e1) { return false }
  }
  function closeSellScreen() {
    try { mc.setScreen(null) } catch (e1) {}
    sell.screen = null
  }
  function backToMenu() {
    closeSellScreen()
    try {
      var mcore = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mcore && mcore.cli && typeof mcore.cli.openMenu === 'function') { mcore.cli.openMenu(); return true }
    } catch (e1) {}
    return false
  }
  function switchMode(next) {
    var m = String(next || 'sell')
    if (m !== 'sell' && m !== 'codex' && m !== 'shop' && m !== 'rod') m = 'sell'
    mode = m
    sellConfirm = null
    if (mode === 'sell') sendSellRequest()
    else if (mode === 'shop') sendShopRequest()
    else if (mode === 'rod') sendRodRequest()
    else if (mode === 'codex') sendCodexRequest()
    playUiClick(1.05)
  }

  function winLayout(sw, sh) {
    var k = 1
    var availW = sw - 14
    var availH = sh - 10
    if (WIN_W > availW || WIN_H > availH) {
      k = Math.min(availW / WIN_W, availH / WIN_H)
      if (k < 0.42) k = 0.42
    }
    return { k: k, ox: Math.round((sw - WIN_W * k) / 2), oy: Math.round((sh - WIN_H * k) / 2) }
  }

  function drawFishIcon(g, itemId, x, y, size) {
    var st = null
    try {
      var TA = (typeof global !== 'undefined' && global) ? global.TradeAuction : null
      if (TA && typeof TA.makeDisplayStack === 'function') st = TA.makeDisplayStack(itemId, 1, '', null)
    } catch (e1) { st = null }
    if (!st) { try { st = Item.of(itemId) } catch (e2) { st = null } }
    if (!st) return false
    var s = Math.max(8, Math.round(Number(size) || 16))
    var sc = s / 16
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
      return true
    } catch (e3) {
      try { g.pose().popPose() } catch (e4) {}
      return false
    }
  }
  function boxBorderP(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function drawChipP(g, font, x, y, text, bg, fg) {
    var w = Math.ceil(tw(font, text)) + 8
    var h = 12
    fillRect(g, x, y, w, h, bg)
    boxBorderP(g, x, y, w, h, PC.edgeDark)
    drawCentered(g, font, text, x + w / 2, y + 1, fg, false)
    return w
  }
  function fitTextP(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (tw(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && tw(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function drawScaledLeft(g, font, text, x, y, scale, col, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    var sc = Number(scale) || 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    if (Math.abs(sc - 1) < 0.01) {
      drawStr(g, font, str, Math.round(x), Math.round(y), col, false)
      return
    }
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(x, y, 0)
      pose.scale(sc, sc, 1)
      drawStr(g, font, str, 0, 0, col, false)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawStr(g, font, fitTextP(font, str, maxW > 0 ? maxW : 9999), x, y, col, false)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }
  function drawSellButton(g, font, x, y, w, h, label, hov, disabled) {
    var bg = disabled ? PC.paperDk : (hov ? PC.sageHi : PC.sage)
    fillRect(g, x + 1, y + 1, w, h, PC.shade)
    fillRect(g, x, y, w, h, bg)
    boxBorderP(g, x, y, w, h, PC.sageDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, disabled ? PC.lineSoft : (0x6692B27A | 0))
    drawCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), disabled ? PC.inkFaint : PC.offwhite, false)
  }
  function drawTabP(g, font, x, y, w, h, label, active, hov) {
    fillRect(g, x, y, w, h, active ? PC.sage : (hov ? PC.cardHi : PC.card))
    boxBorderP(g, x, y, w, h, active ? PC.sageDk : PC.line)
    if (active) fillRect(g, x + 1, y + 1, w - 2, 1, PC.sageHi)
    drawCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), active ? PC.offwhite : PC.inkSoft, false)
  }

  // ── 창 틀 + 탭 ──────────────────────────────────────────────────
  // 4탭 허브 — 물고기 판매 / 낚시 상점 / 낚싯대 커스텀 / 낚시 도감 (2026-12-26)
  //   x: 146 + 82 + 2 + 82 + 2 + 102 + 2 + 84 = 502 ≤ WIN_W-28(508) — 우측 X 버튼과 겹치지 않는다.
  function tabRects() {
    return [
      { id: 'sell', x: 146, y: 10, w: 82, h: 18, label: '물고기 판매' },
      { id: 'shop', x: 230, y: 10, w: 82, h: 18, label: '낚시 상점' },
      { id: 'rod', x: 314, y: 10, w: 102, h: 18, label: '낚싯대 커스텀' },
      { id: 'codex', x: 418, y: 10, w: 84, h: 18, label: '낚시 도감' }
    ]
  }
  function drawWindowFrame(g, font, clicks, vx, vy, inRect, pushClick) {
    fillRect(g, 3, 4, WIN_W, WIN_H, PC.shadow)
    fillRect(g, 0, 0, WIN_W, WIN_H, PC.paper)
    fillRect(g, 1, 1, WIN_W - 2, 2, PC.paperHi)
    boxBorderP(g, 0, 0, WIN_W, WIN_H, PC.edgeDark)
    boxBorderP(g, 2, 2, WIN_W - 4, WIN_H - 4, PC.line)
    fillRect(g, 12, 34, WIN_W - 24, 1, PC.lineSoft)

    // 머리띠
    var headId = mode === 'shop' ? 'kubejs:bait_worm' : (mode === 'codex' ? 'kubejs:fish_dragon_carp' : (mode === 'rod' ? 'kubejs:rod_dragon' : 'kubejs:fish_crucian'))
    var headTxt = mode === 'shop' ? '낚시 상점' : (mode === 'codex' ? '낚시 도감' : (mode === 'rod' ? '낚싯대 커스텀' : '물고기 판매'))
    drawFishIcon(g, headId, 14, 8, 20)
    drawScaledLeft(g, font, headTxt, 40, 8, 1.45, PC.ink, 100)
    // 탭
    var tabs = tabRects()
    for (var i = 0; i < tabs.length; i++) {
      var tb = tabs[i]
      var hov = inRect(vx, vy, tb.x, tb.y, tb.w, tb.h)
      drawTabP(g, font, tb.x, tb.y, tb.w, tb.h, tb.label, mode === tb.id, hov)
      pushClick(tb.x, tb.y, tb.w, tb.h, 'tab:' + tb.id)
    }
    // 닫기 X
    var closeHov = inRect(vx, vy, WIN_W - 28, 7, 20, 20)
    fillRect(g, WIN_W - 28, 7, 20, 20, closeHov ? PC.cardHi : PC.card)
    boxBorderP(g, WIN_W - 28, 7, 20, 20, closeHov ? PC.sage : PC.line)
    drawCentered(g, font, 'X', WIN_W - 18, 13, closeHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(WIN_W - 28, 7, 20, 20, 'close')
  }

  // ── 탭 1: 물고기 판매 ───────────────────────────────────────────
  function drawSellBody(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < sell.busyUntil
    // 요약 줄
    fillRect(g, 12, 38, WIN_W - 24, 30, PC.card)
    boxBorderP(g, 12, 38, WIN_W - 24, 30, PC.lineSoft)
    fillRect(g, 12, 38, 3, 30, PC.sage)
    drawStr(g, font, '보유 물고기', 22, 49, PC.inkSoft, false)
    drawStr(g, font, String(sell.count) + '마리', 76, 49, PC.ink, false)
    drawStr(g, font, '총 예상 판매 금액', 128, 49, PC.inkSoft, false)
    drawStr(g, font, F.comma(sell.total) + '원', 214, 49, PC.inkGold, false)
    var allBtnX = WIN_W - 24 - 76
    var allHov = inRect(vx, vy, allBtnX, 43, 66, 20)
    drawSellButton(g, font, allBtnX, 43, 66, 20, '전체 판매', allHov, busy || sell.rows.length < 1)
    pushClick(allBtnX, 43, 66, 20, 'sellall')

    // 목록 판
    fillRect(g, 12, 72, WIN_W - 24, 172, PC.paperDk)
    boxBorderP(g, 12, 72, WIN_W - 24, 172, PC.line)
    fillRect(g, 13, 73, WIN_W - 26, 1, PC.paperHi)

    if (!sell.loaded) {
      drawCentered(g, font, '불러오는 중...', WIN_W / 2, 146, PC.inkFaint, false)
    } else if (sell.rows.length < 1) {
      drawFishIcon(g, F.FISH.length > 1 ? F.FISH[1].id : 'kubejs:fish_crucian', WIN_W / 2 - 16, 104, 32)
      drawCentered(g, font, '판매할 커스텀 물고기가 없어요.', WIN_W / 2, 146, PC.ink, false)
      drawCentered(g, font, '바다나 강에서 낚시로 물고기를 잡으면 여기에 표시됩니다.', WIN_W / 2, 166, PC.inkSoft, false)
    } else {
      var maxScroll = sellMaxScroll()
      var top = sell.scroll
      var visible = Math.min(SELL_ROWS_VISIBLE, sell.rows.length - top)
      for (var i = 0; i < visible; i++) {
        var row = sell.rows[top + i]
        if (!row) continue
        var rx = 16
        var ry = 76 + i * SELL_ROW_H
        var rw = WIN_W - 36
        var rh = 30
        var rhov = inRect(vx, vy, rx, ry, rw, rh)
        fillRect(g, rx, ry, rw, rh, rhov ? PC.cardHi : PC.card)
        boxBorderP(g, rx, ry, rw, rh, rhov ? PC.sage : PC.lineSoft)
        if (rhov) fillRect(g, rx, ry, 3, rh, PC.sage)
        drawFishIcon(g, row.itemId, rx + 4, ry + 3, 24)
        var nx = rx + 34
        var nameStr = row.fish.name
        drawStr(g, font, nameStr, nx, ry + 5, PC.ink, false)
        var cx = nx + tw(font, nameStr) + 5
        var gcol = gradeChipColors(row.fish.grade)
        var gname = ''
        var gg = F.gradeOf(row.fish.grade)
        if (gg) gname = gg.name
        cx += drawChipP(g, font, cx, ry + 4, gname, gcol.bg, gcol.fg) + 3
        if (row.tier === 'big') cx += drawChipP(g, font, cx, ry + 4, '대어', (0xFF507A44 | 0), PC.offwhite) + 3
        else if (row.tier === 'whale') cx += drawChipP(g, font, cx, ry + 4, '월척', (0xFF9A7220 | 0), (0xFFFFF2B0 | 0)) + 3
        if (row.record) drawChipP(g, font, cx, ry + 4, '★기록', PC.gold, (0xFFFFF2B0 | 0))
        var statStr = F.fmt1(row.sizeCm) + ' cm  ·  ' + F.fmt2(row.weightKg) + ' kg' + (row.perfect ? '  ·  완벽' : '')
        drawScaledLeft(g, font, statStr, nx, ry + 17, 1.0, PC.inkSoft, rw - 34 - 58)
        var priceStr = F.comma(row.price) + '원'
        drawStr(g, font, priceStr, rx + rw - 56 - tw(font, priceStr), ry + 11, PC.inkGold, false)
        var btx = rx + rw - 50
        var bth = inRect(vx, vy, btx, ry + 6, 44, 18)
        drawSellButton(g, font, btx, ry + 6, 44, 18, '판매', bth, busy)
        pushClick(btx, ry + 6, 44, 18, 'sell:' + row.slot)
      }
      if (maxScroll > 0) {
        var sbX = WIN_W - 22
        var upHov = inRect(vx, vy, sbX, 76, 10, 12)
        var dnHov = inRect(vx, vy, sbX, 232, 10, 12)
        fillRect(g, sbX, 76, 10, 168, PC.paper)
        boxBorderP(g, sbX, 76, 10, 168, PC.lineSoft)
        drawCentered(g, font, '▲', sbX + 5, 77, upHov ? PC.sageDeep : PC.inkSoft, false)
        drawCentered(g, font, '▼', sbX + 5, 232, dnHov ? PC.sageDeep : PC.inkSoft, false)
        pushClick(sbX, 76, 10, 12, 'scroll:-1')
        pushClick(sbX, 232, 10, 12, 'scroll:1')
        var trackH = 138
        var thumbH = Math.max(16, Math.round(trackH * SELL_ROWS_VISIBLE / sell.rows.length))
        var thumbY = 90 + Math.round((trackH - thumbH) * (top / maxScroll))
        fillRect(g, sbX + 2, thumbY, 6, thumbH, PC.sage)
        drawCentered(g, font, String(top + 1) + '-' + String(Math.min(sell.rows.length, top + SELL_ROWS_VISIBLE)) + ' / ' + sell.rows.length,
          WIN_W / 2, 247, PC.inkFaint, false)
      }
    }

    if (sell.msg) {
      var mcol = sell.msgKind === 'err' ? PC.red : PC.sageDeep
      drawScaledLeft(g, font, sell.msg, 18, 254, 1.0, mcol, WIN_W - 36)
    } else {
      drawStr(g, font, '물고기를 누르면 [판매] 버튼으로 한 마리씩, [전체 판매]로 한 번에 팔 수 있어요.', 18, 255, PC.inkFaint, false)
    }

    var backX = 16
    var backHov = inRect(vx, vy, backX, 276, 78, 20)
    fillRect(g, backX, 276, 78, 20, backHov ? PC.cardHi : PC.card)
    boxBorderP(g, backX, 276, 78, 20, backHov ? PC.sage : PC.line)
    drawCentered(g, font, '← 메뉴로', backX + 39, 282, backHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(backX, 276, 78, 20, 'back')
    var clX = WIN_W - 16 - 56
    var clHov = inRect(vx, vy, clX, 276, 56, 20)
    fillRect(g, clX, 276, 56, 20, clHov ? PC.cardHi : PC.card)
    boxBorderP(g, clX, 276, 56, 20, clHov ? PC.sage : PC.line)
    drawCentered(g, font, '닫기', clX + 28, 282, clHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(clX, 276, 56, 20, 'close')
    if (sell.balance >= 0) {
      drawCentered(g, font, '계좌 잔액: ' + F.comma(sell.balance) + '원', WIN_W / 2, 282, PC.inkGold, false)
    }
  }

  // ── 판매 확인 창 (판매/전체 판매 공통) ──────────────────────────
  function drawSellConfirm(g, font, vx, vy, inRect, pushClick) {
    if (!sellConfirm) return
    fillRect(g, 0, 0, WIN_W, WIN_H, (0x99000000 | 0))
    var pw = 300, ph = 132
    var px = Math.round((WIN_W - pw) / 2), py = Math.round((WIN_H - ph) / 2)
    fillRect(g, px + 2, py + 3, pw, ph, PC.shadow)
    fillRect(g, px, py, pw, ph, PC.paper)
    boxBorderP(g, px, py, pw, ph, PC.edgeDark)
    boxBorderP(g, px + 2, py + 2, pw - 4, ph - 4, PC.line)
    drawScaledLeft(g, font, '진짜 팔꺼예요?', px + 20, py + 14, 1.35, PC.ink, pw - 40)
    var line1 = sellConfirm.kind === 'all'
      ? '보유 물고기 ' + sellConfirm.count + '마리를 전부 판매합니다.'
      : sellConfirm.name + ' 1마리를 판매합니다.'
    drawStr(g, font, line1, px + 20, py + 44, PC.inkSoft, false)
    drawStr(g, font, '판매 금액', px + 20, py + 64, PC.inkSoft, false)
    drawStr(g, font, F.comma(sellConfirm.price) + '원', px + 76, py + 64, PC.inkGold, false)
    var bw = 104, bh = 24, by = py + ph - 40
    var okX = px + 32, noX = px + pw - 32 - bw
    var okHov = inRect(vx, vy, okX, by, bw, bh)
    var noHov = inRect(vx, vy, noX, by, bw, bh)
    drawSellButton(g, font, okX, by, bw, bh, '확인 · 판매', okHov, false)
    pushClick(okX, by, bw, bh, 'confirm_sell')
    fillRect(g, noX, by, bw, bh, noHov ? PC.cardHi : PC.card)
    boxBorderP(g, noX, by, bw, bh, noHov ? PC.red : PC.line)
    drawCentered(g, font, '취소', noX + bw / 2, by + 8, noHov ? PC.red : PC.inkSoft, false)
    pushClick(noX, by, bw, bh, 'cancel_sell')
  }

  // ── 탭 4: 낚시 도감 (33종 · 등급 필터 칩 · 등급/서식 배지 · 2열 스크롤) ───────
  var CODEX_COLS = 2
  var CODEX_ROWS_VISIBLE = 6
  var CODEX_CELL_H = 30
  var CODEX_FILTERS = [
    { id: 'all', label: '전체' },
    { id: 'common', label: '일반' },
    { id: 'uncommon', label: '고급' },
    { id: 'rare', label: '희귀' },
    { id: 'legendary', label: '전설' },
    { id: 'mythic', label: '신화' }
  ]
  function codexFiltered() {
    var out = []
    for (var i = 0; i < codex.rows.length; i++) {
      var r = codex.rows[i]
      if (codexFilter === 'all' || (r.fish && r.fish.grade === codexFilter)) out.push(r)
    }
    return out
  }
  function codexMaxScroll() {
    var list = codexFiltered()
    var rowsN = Math.ceil(list.length / CODEX_COLS)
    var m = rowsN - CODEX_ROWS_VISIBLE
    return m > 0 ? m : 0
  }
  function codexFilterCount(fid) {
    if (fid === 'all') return codex.rows.length
    var n = 0
    for (var i = 0; i < codex.rows.length; i++) if (codex.rows[i].fish && codex.rows[i].fish.grade === fid) n++
    return n
  }

  function drawCodexBody(g, font, vx, vy, inRect, pushClick) {
    // 요약 줄
    fillRect(g, 12, 38, WIN_W - 24, 22, PC.card)
    boxBorderP(g, 12, 38, WIN_W - 24, 22, PC.lineSoft)
    fillRect(g, 12, 38, 3, 22, PC.sage)
    drawStr(g, font, '발견', 20, 45, PC.inkSoft, false)
    drawStr(g, font, String(codex.discovered) + '/' + String(codex.total) + '종', 46, 45, codex.discovered >= codex.total ? PC.sageDeep : PC.ink, false)
    var rewardTxt = (codex.completed ? '✔ 전종 완성! ' : '전종 완성 보상: ') + '칭호 [' + codex.title + '] + ' + F.comma(codex.rewardMoney) + '원 + 황금 떡밥 ' + codex.rewardBait + '개'
    drawScaledLeft(g, font, rewardTxt, 112, 45, 1.0, codex.completed ? PC.sageDeep : PC.inkGold, WIN_W - 112 - 22)

    // 등급 필터 칩 (전체 / 일반 / 고급 / 희귀 / 전설 / 신화 — 칩마다 종수)
    var fcx = 16
    for (var fi = 0; fi < CODEX_FILTERS.length; fi++) {
      var ff = CODEX_FILTERS[fi]
      var flabel = ff.label + ' ' + codexFilterCount(ff.id)
      var fw = Math.ceil(tw(font, flabel)) + 14
      var fh = 14
      var fhov = inRect(vx, vy, fcx, 64, fw, fh)
      var fact = codexFilter === ff.id
      fillRect(g, fcx, 64, fw, fh, fact ? PC.sage : (fhov ? PC.cardHi : PC.card))
      boxBorderP(g, fcx, 64, fw, fh, fact ? PC.sageDk : PC.line)
      drawCentered(g, font, flabel, fcx + fw / 2, 67, fact ? PC.offwhite : PC.inkSoft, false)
      pushClick(fcx, 64, fw, fh, 'cfilter:' + ff.id)
      fcx += fw + 4
    }
    var list0 = codexFiltered()
    var rowsAll = Math.ceil(list0.length / CODEX_COLS)
    if (codex.loaded && rowsAll > CODEX_ROWS_VISIBLE) {
      var pgTxt = String(Math.min(rowsAll, codex.scroll + 1)) + '-' + String(Math.min(rowsAll, codex.scroll + CODEX_ROWS_VISIBLE)) + ' / ' + String(rowsAll)
      drawScaledRight(g, font, pgTxt, WIN_W - 16, 67, 0.9, PC.inkFaint, 60)
    }

    // 목록 판
    fillRect(g, 12, 82, WIN_W - 24, 180, PC.paperDk)
    boxBorderP(g, 12, 82, WIN_W - 24, 180, PC.line)
    fillRect(g, 13, 83, WIN_W - 26, 1, PC.paperHi)
    if (!codex.loaded) {
      drawCentered(g, font, '불러오는 중...', WIN_W / 2, 164, PC.inkFaint, false)
      return
    }
    var list = codexFiltered()
    var maxScroll = codexMaxScroll()
    if (codex.scroll > maxScroll) codex.scroll = maxScroll
    var top = codex.scroll
    if (!list.length) drawCentered(g, font, '이 등급의 어종이 없어요.', WIN_W / 2, 164, PC.inkFaint, false)
    var cellW = 250
    var startX = 14
    var startY = 84
    var perPage = CODEX_COLS * CODEX_ROWS_VISIBLE
    for (var i = 0; i < perPage; i++) {
      var idx = top * CODEX_COLS + i
      if (idx >= list.length) break
      var r = list[idx]
      var col = i % CODEX_COLS
      var rowI = Math.floor(i / CODEX_COLS)
      var cx0 = startX + col * (cellW + 8)
      var cy0 = startY + rowI * CODEX_CELL_H
      var ch = CODEX_CELL_H - 2
      fillRect(g, cx0, cy0, cellW, ch, r.caught ? PC.card : PC.paperDk)
      boxBorderP(g, cx0, cy0, cellW, ch, PC.lineSoft)
      if (r.caught) fillRect(g, cx0, cy0, 3, ch, PC.sage)
      // 아이콘 — 미발견은 ? 처리
      if (r.caught) drawFishIcon(g, r.fish.id, cx0 + 5, cy0 + 5, 18)
      else drawCentered(g, font, '?', cx0 + 15, cy0 + 11, PC.inkFaint, false)
      var nx = cx0 + 27
      var nameStr = r.caught ? r.fish.name : '???'
      drawScaledLeft(g, font, nameStr, nx, cy0 + 3, 1.0, r.caught ? PC.ink : PC.inkFaint, 66)
      var bx = nx + Math.min(66, Math.ceil(tw(font, nameStr))) + 4
      // 등급 배지
      var gg = F.gradeOf(r.fish.grade)
      var gcol = gradeChipColors(r.fish.grade)
      bx += drawChipP(g, font, bx, cy0 + 3, gg ? gg.name : '', gcol.bg, gcol.fg) + 3
      // 서식 배지 (강 · 바다 · 밤 · 바다 · 비 · 바다 등)
      var hab = F.HABITAT_LABEL[r.fish.habitat] || '강 · 바다'
      drawChipP(g, font, bx, cy0 + 3, hab, (0xFF3F5A66 | 0), PC.offwhite)
      // 둘째 줄 — 내 기록 또는 미발견 안내 + 서버 최고 기록
      if (r.caught) {
        var stat = r.count + '마리 · ' + F.fmt1(r.bestSize) + 'cm / ' + F.fmt2(r.bestWeight) + 'kg'
        if (r.bestTier === 'whale') stat += ' · 월척'
        else if (r.bestTier === 'big') stat += ' · 대어'
        drawScaledLeft(g, font, stat, nx, cy0 + 16, 0.88, PC.inkSoft, 152)
      } else {
        drawScaledLeft(g, font, '미발견 — ' + hab + '에서 낚을 수 있어요', nx, cy0 + 16, 0.86, PC.inkFaint, 152)
      }
      if (r.worldHolder) {
        var wr = '🏆' + F.fmt1(r.worldSize) + ' ' + r.worldHolder
        drawScaledRight(g, font, wr, cx0 + cellW - 5, cy0 + 16, 0.84, PC.inkGold, 92)
      }
    }
    if (maxScroll > 0) {
      var sbX = WIN_W - 22
      var upHov = inRect(vx, vy, sbX, 84, 10, 12)
      var dnHov = inRect(vx, vy, sbX, 244, 10, 12)
      fillRect(g, sbX, 84, 10, 172, PC.paper)
      boxBorderP(g, sbX, 84, 10, 172, PC.lineSoft)
      drawCentered(g, font, '▲', sbX + 5, 85, upHov ? PC.sageDeep : PC.inkSoft, false)
      drawCentered(g, font, '▼', sbX + 5, 244, dnHov ? PC.sageDeep : PC.inkSoft, false)
      pushClick(sbX, 84, 10, 12, 'cscroll:-1')
      pushClick(sbX, 244, 10, 12, 'cscroll:1')
      var trackH = 140
      var thumbH = Math.max(16, Math.round(trackH * CODEX_ROWS_VISIBLE / Math.max(1, Math.ceil(list.length / CODEX_COLS))))
      var thumbY = 99 + Math.round((trackH - thumbH) * (maxScroll > 0 ? top / maxScroll : 0))
      fillRect(g, sbX + 2, thumbY, 6, thumbH, PC.sage)
    }

    // 아래 안내 · 버튼
    var tip = '🏆 = 서버 전체 최대 cm 신기록 보유자 · 내 최고 기록은 도감 첫 등록 · 갱신 때 배지가 붙습니다.'
    drawScaledLeft(g, font, tip, 18, 266, 0.88, PC.inkFaint, WIN_W - 120)
    var backX = 16
    var backHov = inRect(vx, vy, backX, 276, 78, 20)
    fillRect(g, backX, 276, 78, 20, backHov ? PC.cardHi : PC.card)
    boxBorderP(g, backX, 276, 78, 20, backHov ? PC.sage : PC.line)
    drawCentered(g, font, '← 메뉴로', backX + 39, 282, backHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(backX, 276, 78, 20, 'back')
    var clX = WIN_W - 16 - 56
    var clHov = inRect(vx, vy, clX, 276, 56, 20)
    fillRect(g, clX, 276, 56, 20, clHov ? PC.cardHi : PC.card)
    boxBorderP(g, clX, 276, 56, 20, clHov ? PC.sage : PC.line)
    drawCentered(g, font, '닫기', clX + 28, 282, clHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(clX, 276, 56, 20, 'close')
  }

  // ── 탭 3: 낚싯대 커스텀 (3슬롯 — 미끼 실제 장착/교체 · 찌 준비 중 · 릴 준비 중) ──
  function drawRodComingCard(g, font, x, y, w, h, title, desc, iconId) {
    fillRect(g, x, y, w, h, PC.paperDk)
    boxBorderP(g, x, y, w, h, PC.lineSoft)
    fillRect(g, x, y, w, 3, PC.lineSoft)
    drawStr(g, font, title, x + 10, y + 9, PC.ink, false)
    var chipW = Math.ceil(tw(font, '준비 중')) + 10
    fillRect(g, x + w - chipW - 8, y + 6, chipW, 13, (0xFF9C927E | 0))
    boxBorderP(g, x + w - chipW - 8, y + 6, chipW, 13, PC.edgeDark)
    drawCentered(g, font, '준비 중', x + w - chipW / 2 - 8, y + 9, PC.offwhite, false)
    drawFishIcon(g, iconId, x + w / 2 - 15, y + 28, 30)
    drawCentered(g, font, '커스텀 슬롯 준비 중', x + w / 2, y + 66, PC.inkFaint, false)
    drawScaledCentered(g, font, desc, x + w / 2, y + 80, PC.inkFaint, 0.86, w - 16)
  }

  function drawRodBody(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < rodUi.busyUntil
    var eqBase = rodUi.equip || ''
    var eqBait = eqBase ? F.baitByBase(eqBase) : null
    var cardY = 42, cardH = 102, cardW = 164
    var xs = [16, 186, 356]

    // ① 미끼 슬롯 — 실제 장착/교체
    fillRect(g, xs[0], cardY, cardW, cardH, PC.card)
    boxBorderP(g, xs[0], cardY, cardW, cardH, eqBait ? PC.sage : PC.lineSoft)
    if (eqBait) fillRect(g, xs[0], cardY, 3, cardH, PC.sage)
    drawStr(g, font, '미끼 슬롯', xs[0] + 10, cardY + 6, PC.ink, false)
    drawFishIcon(g, eqBait ? eqBait.id : 'kubejs:bait_worm', xs[0] + 8, cardY + 20, 26)
    drawScaledLeft(g, font, eqBait ? eqBait.name : '장착 없음', xs[0] + 40, cardY + 22, 1.0, eqBait ? PC.ink : PC.inkFaint, cardW - 46)
    var ownTxt = eqBait ? ('보유 ' + (rodUi.baits[eqBait.base] || 0) + '개') : '아래에서 미끼를 골라 장착'
    drawScaledLeft(g, font, ownTxt, xs[0] + 40, cardY + 35, 0.86, eqBait ? PC.sageDeep : PC.inkFaint, cardW - 46)
    drawScaledLeft(g, font, eqBait ? eqBait.summary : '장착하면 다음 입질부터 그 미끼를 우선 사용해요.', xs[0] + 8, cardY + 54, 0.84, PC.inkSoft, cardW - 14)
    if (eqBait) {
      var unX = xs[0] + 8, unY = cardY + cardH - 26, unW = cardW - 16, unH = 18
      var unHov = inRect(vx, vy, unX, unY, unW, unH)
      fillRect(g, unX, unY, unW, unH, unHov ? PC.cardHi : PC.paperDk)
      boxBorderP(g, unX, unY, unW, unH, unHov ? PC.red : PC.line)
      drawCentered(g, font, '미끼 장착 해제', unX + unW / 2, unY + 5, unHov ? PC.red : PC.inkSoft, false)
      pushClick(unX, unY, unW, unH, 'rod_unequip')
    } else {
      drawCentered(g, font, '아직 장착한 미끼가 없어요', xs[0] + cardW / 2, cardY + cardH - 17, PC.inkFaint, false)
    }

    // ② 찌 커스텀 · ③ 릴 커스텀 — 준비 중 슬롯
    drawRodComingCard(g, font, xs[1], cardY, cardW, cardH, '찌 커스텀', '찌 모양·색을 바꾸는 커스텀', 'kubejs:rod_bamboo')
    drawRodComingCard(g, font, xs[2], cardY, cardW, cardH, '릴 커스텀', '릴 종류·성능을 올리는 커스텀', 'kubejs:rod_bronze')

    // 미끼 목록 — 선택해 장착/교체
    drawStr(g, font, '미끼 선택', 18, 150, PC.ink, false)
    drawScaledLeft(g, font, '보유한 미끼만 장착할 수 있어요 · 입질 때 자동으로 1개 소모', 64, 151, 0.86, PC.inkFaint, WIN_W - 64 - 18)
    for (var i = 0; i < F.BAITS.length; i++) {
      var b = F.BAITS[i]
      var ry = 162 + i * 31
      var rx = 16
      var rw = WIN_W - 32
      var isEquipped = eqBase === b.base
      var own = rodUi.baits[b.base] || 0
      fillRect(g, rx, ry, rw, 28, isEquipped ? PC.cardHi : PC.card)
      boxBorderP(g, rx, ry, rw, 28, isEquipped ? PC.sage : PC.lineSoft)
      if (isEquipped) fillRect(g, rx, ry, 3, 28, PC.sage)
      drawFishIcon(g, b.id, rx + 5, ry + 4, 20)
      drawStr(g, font, b.name, rx + 30, ry + 4, PC.ink, false)
      drawScaledLeft(g, font, b.summary, rx + 30, ry + 15, 0.86, PC.inkSoft, 260)
      drawStr(g, font, '보유 ' + own + '개', rx + 298, ry + 10, own > 0 ? PC.sageDeep : PC.inkFaint, false)
      var btx = rx + rw - 6 - 60
      var bth = inRect(vx, vy, btx, ry + 5, 60, 18)
      if (isEquipped) {
        drawChipP(g, font, btx + 6, ry + 8, '장착 중', PC.sage, PC.offwhite)
        pushClick(btx, ry + 5, 60, 18, 'equip_same')
      } else if (own > 0) {
        drawSellButton(g, font, btx, ry + 5, 60, 18, eqBase ? '교체' : '장착', bth, busy)
        pushClick(btx, ry + 5, 60, 18, 'equip:' + b.base)
      } else {
        drawSellButton(g, font, btx, ry + 5, 60, 18, '장착', bth, true)
        pushClick(btx, ry + 5, 60, 18, 'equip_none:' + b.base)
      }
    }

    // 아래 — 안내/메시지 · 잔액 · 버튼
    if (rodUi.msg) {
      var mcol = rodUi.msgKind === 'err' ? PC.red : PC.sageDeep
      drawScaledLeft(g, font, rodUi.msg, 18, 258, 1.0, mcol, WIN_W - 36)
    } else {
      drawScaledLeft(g, font, '낚싯대는 손에 드는 장비라 상점 탭에서 구매·업그레이드해요. (장착 버튼은 미끼에만)', 18, 258, 0.9, PC.inkFaint, WIN_W - 36)
    }
    var backX = 16
    var backHov = inRect(vx, vy, backX, 276, 78, 20)
    fillRect(g, backX, 276, 78, 20, backHov ? PC.cardHi : PC.card)
    boxBorderP(g, backX, 276, 78, 20, backHov ? PC.sage : PC.line)
    drawCentered(g, font, '← 메뉴로', backX + 39, 282, backHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(backX, 276, 78, 20, 'back')
    var clX = WIN_W - 16 - 56
    var clHov = inRect(vx, vy, clX, 276, 56, 20)
    fillRect(g, clX, 276, 56, 20, clHov ? PC.cardHi : PC.card)
    boxBorderP(g, clX, 276, 56, 20, clHov ? PC.sage : PC.line)
    drawCentered(g, font, '닫기', clX + 28, 282, clHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(clX, 276, 56, 20, 'close')
    if (rodUi.balance >= 0) {
      drawCentered(g, font, '계좌 잔액: ' + F.comma(rodUi.balance) + '원', WIN_W / 2, 282, PC.inkGold, false)
    }
  }

  // ── 탭 3: 미끼·낚싯대 상점 ───────────────────────────────────────
  function drawShopBody(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < shop.busyUntil
    // 왼쪽 — 미끼 3종
    fillRect(g, 12, 38, 240, 216, PC.paperDk)
    boxBorderP(g, 12, 38, 240, 216, PC.line)
    fillRect(g, 13, 39, 238, 1, PC.paperHi)
    drawStr(g, font, '미끼 (입질 때 자동 1개 사용)', 20, 45, PC.ink, false)
    for (var i = 0; i < F.BAITS.length; i++) {
      var b = F.BAITS[i]
      var ry = 60 + i * 64
      var rx = 18
      var rw = 228
      fillRect(g, rx, ry, rw, 58, PC.card)
      boxBorderP(g, rx, ry, rw, 58, PC.lineSoft)
      drawFishIcon(g, b.id, rx + 5, ry + 5, 22)
      drawStr(g, font, b.name, rx + 32, ry + 4, PC.ink, false)
      var own = shop.baits[b.base] || 0
      var ownTxt = '보유 ' + own
      drawStr(g, font, ownTxt, rx + rw - 8 - tw(font, ownTxt), ry + 4, own > 0 ? PC.sageDeep : PC.inkFaint, false)
      drawScaledLeft(g, font, b.summary, rx + 32, ry + 16, 0.9, PC.inkSoft, rw - 38)
      drawScaledLeft(g, font, b.desc, rx + 6, ry + 28, 0.82, PC.inkFaint, rw - 12)
      drawStr(g, font, F.comma(b.price) + '원', rx + 6, ry + 42, PC.inkGold, false)
      var b1x = rx + rw - 8 - 42 - 46
      var b1h = inRect(vx, vy, b1x, ry + 38, 42, 16)
      drawSellButton(g, font, b1x, ry + 38, 42, 16, '1개', b1h, busy)
      pushClick(b1x, ry + 38, 42, 16, 'buy:' + b.base + ':1')
      var b10x = b1x + 46
      var b10h = inRect(vx, vy, b10x, ry + 38, 42, 16)
      drawSellButton(g, font, b10x, ry + 38, 42, 16, '10개', b10h, busy)
      pushClick(b10x, ry + 38, 42, 16, 'buy:' + b.base + ':10')
    }

    // 오른쪽 — 낚싯대 5단계
    fillRect(g, 258, 38, 266, 216, PC.paperDk)
    boxBorderP(g, 258, 38, 266, 216, PC.line)
    fillRect(g, 259, 39, 264, 1, PC.paperHi)
    drawStr(g, font, '낚싯대 (단계가 오를수록 잡기 쉬워져요)', 266, 45, PC.ink, false)
    for (var j = 0; j < F.RODS.length; j++) {
      var r = F.RODS[j]
      var y2 = 60 + j * 38
      var x2 = 264
      var w2 = 254
      fillRect(g, x2, y2, w2, 34, PC.card)
      boxBorderP(g, x2, y2, w2, 34, PC.lineSoft)
      drawFishIcon(g, r.id, x2 + 4, y2 + 5, 22)
      drawStr(g, font, 'Lv.' + r.level + ' ' + r.name, x2 + 30, y2 + 3, PC.ink, false)
      var ownN = shop.rods[r.level] || 0
      var upgOnly = r.level >= 2            // Lv.2~5 는 직전 단계 낚싯대를 소모하는 업그레이드로만 얻는다
      var prevRod = upgOnly ? (F.rodByLevel(r.level - 1) || null) : null
      var hasPrev = upgOnly && prevRod ? ((shop.rods[r.level - 1] || 0) > 0) : false
      var canUpg = ownN < 1 && upgOnly && hasPrev
      var bx = x2 + w2 - 6 - 48
      if (ownN > 0) {
        drawChipP(g, font, x2 + 30, y2 + 23, '보유 ' + ownN, PC.sage, PC.offwhite)
      } else if (upgOnly) {
        if (canUpg) {
          drawScaledLeft(g, font, '업그레이드 ' + F.comma(r.upgradeCost) + '원', x2 + 30, y2 + 25, 0.95, PC.inkGold, 148)
        } else if (prevRod) {
          drawScaledLeft(g, font, '필요: Lv.' + prevRod.level + ' ' + prevRod.name, x2 + 30, y2 + 25, 0.9, PC.inkFaint, 148)
        }
      } else {
        drawStr(g, font, F.comma(r.price) + '원', x2 + 30, y2 + 25, PC.inkGold, false)
      }
      if (ownN < 1) {
        var bh = inRect(vx, vy, bx, y2 + 9, 48, 16)
        var bDisabled = busy || (upgOnly && !hasPrev)
        drawSellButton(g, font, bx, y2 + 9, 48, 16, upgOnly ? '업그레이드' : '구매', bh && !bDisabled, bDisabled)
        pushClick(bx, y2 + 9, 48, 16, upgOnly ? (hasPrev ? ('upg:' + r.level) : ('upgneed:' + r.level)) : ('buy:' + r.base + ':1'))
      }
    }

    // 아래 — 잔액 · 메시지 · 닫기
    if (shop.msg) {
      var mcol = shop.msgKind === 'err' ? PC.red : PC.sageDeep
      drawScaledLeft(g, font, shop.msg, 18, 260, 1.0, mcol, WIN_W - 36)
    } else {
      drawScaledLeft(g, font, 'Lv.2~5 낚싯대는 직전 단계 낚싯대를 업그레이드해야 얻을 수 있어요 · 미끼는 입질 때 자동 1개 사용', 18, 260, 0.9, PC.inkFaint, WIN_W - 36)
    }
    var backX = 16
    var backHov = inRect(vx, vy, backX, 276, 78, 20)
    fillRect(g, backX, 276, 78, 20, backHov ? PC.cardHi : PC.card)
    boxBorderP(g, backX, 276, 78, 20, backHov ? PC.sage : PC.line)
    drawCentered(g, font, '← 메뉴로', backX + 39, 282, backHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(backX, 276, 78, 20, 'back')
    var clX = WIN_W - 16 - 56
    var clHov = inRect(vx, vy, clX, 276, 56, 20)
    fillRect(g, clX, 276, 56, 20, clHov ? PC.cardHi : PC.card)
    boxBorderP(g, clX, 276, 56, 20, clHov ? PC.sage : PC.line)
    drawCentered(g, font, '닫기', clX + 28, 282, clHov ? PC.sageDeep : PC.inkSoft, false)
    pushClick(clX, 276, 56, 20, 'close')
    if (shop.balance >= 0) {
      drawCentered(g, font, '계좌 잔액: ' + F.comma(shop.balance) + '원', WIN_W / 2, 282, PC.inkGold, false)
    }
  }

  function drawFishingScreen(g, font, sw, sh, mx, my) {
    var clicks = []
    function pushClick(x, y, w, h, action) { clicks.push({ x: x, y: y, w: w, h: h, action: action }) }
    function inRect(px, py, x, y, w, h) { return px >= x && px < x + w && py >= y && py < y + h }
    var L = winLayout(sw, sh)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    g.pose().pushPose()
    g.pose().translate(L.ox, L.oy, 0)
    g.pose().scale(L.k, L.k, 1)
    try {
      drawWindowFrame(g, font, clicks, vx, vy, inRect, pushClick)
      if (mode === 'shop') drawShopBody(g, font, vx, vy, inRect, pushClick)
      else if (mode === 'rod') drawRodBody(g, font, vx, vy, inRect, pushClick)
      else if (mode === 'codex') drawCodexBody(g, font, vx, vy, inRect, pushClick)
      else { drawSellBody(g, font, vx, vy, inRect, pushClick); drawSellConfirm(g, font, vx, vy, inRect, pushClick) }
    } catch (eDraw) {
      logOnce('screen_draw', eDraw)
    } finally {
      try { g.pose().popPose() } catch (ePop) {}
    }
    return clicks
  }

  function openFishingScreen(tab) {
    if (!mc || !mc.player) return false
    if (!McScreen) { logOnce('sell_noscreen', 'Screen 클래스를 읽지 못했습니다.'); return false }
    mode = (tab === 'shop' || tab === 'codex' || tab === 'rod') ? tab : 'sell'
    sell.rows = []
    sell.count = 0
    sell.total = 0
    sell.loaded = false
    sell.msg = ''
    sell.msgKind = ''
    sell.scroll = 0
    sell.busyUntil = 0
    sell.balance = -1
    sellConfirm = null
    shop.loaded = false
    shop.msg = ''
    shop.msgKind = ''
    shop.balance = -1
    shop.busyUntil = 0
    codex.loaded = false
    codex.msg = ''
    codex.rows = []
    codexFilter = 'all'
    codex.scroll = 0
    rodUi.loaded = false
    rodUi.msg = ''
    rodUi.msgKind = ''
    rodUi.balance = -1
    rodUi.busyUntil = 0
    rodUi.equip = ''
    rodUi.baits = {}
    rodUi.rods = {}
    if (mode === 'sell') sendSellRequest()
    else if (mode === 'shop') sendShopRequest()
    else if (mode === 'rod') sendRodRequest()
    else sendCodexRequest()
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        try { this.super$renderBackground(g, mx, my, partialTick) } catch (e0) {}
        var clicks = []
        try { clicks = drawFishingScreen(g, this.font, this.width, this.height, mx, my) } catch (e1) { logOnce('screen_render', e1) }
        this.__sellClicks = clicks
      },
      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = winLayout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var cl = this.__sellClicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (!(vx >= a.x && vx < a.x + a.w && vy >= a.y && vy < a.y + a.h)) continue
          var act = String(a.action || '')
          if (act === 'close') { playUiClick(0.9); closeSellScreen(); return true }
          if (act === 'back') { playUiClick(0.9); backToMenu(); return true }
          if (act.indexOf('tab:') === 0) { switchMode(act.substring(4)); return true }
          if (act === 'confirm_sell') { confirmSell(); return true }
          if (act === 'cancel_sell') { cancelSellConfirm(); return true }
          if (sellConfirm) return true  // 확인 창이 떠 있으면 아래 버튼 클릭 차단
          if (act === 'sellall') { askSellAll(); return true }
          if (act === 'scroll:-1') { sell.scroll = clampInt(sell.scroll - 1, 0, sellMaxScroll()); playUiClick(1.0); return true }
          if (act === 'scroll:1') { sell.scroll = clampInt(sell.scroll + 1, 0, sellMaxScroll()); playUiClick(1.0); return true }
          if (act.indexOf('sell:') === 0) {
            askSellSlot(parseInt(act.substring(5), 10))
            return true
          }
          if (act.indexOf('cfilter:') === 0) {
            codexFilter = act.substring(8)
            codex.scroll = 0
            playUiClick(1.05)
            return true
          }
          if (act === 'cscroll:-1') { codex.scroll = clampInt(codex.scroll - 1, 0, codexMaxScroll()); playUiClick(1.0); return true }
          if (act === 'cscroll:1') { codex.scroll = clampInt(codex.scroll + 1, 0, codexMaxScroll()); playUiClick(1.0); return true }
          if (act.indexOf('equip:') === 0) { doRodEquip(act.substring(6)); return true }
          if (act === 'rod_unequip') { doRodEquip(''); return true }
          if (act === 'equip_same') { playUiClick(1.0); return true }
          if (act.indexOf('equip_none:') === 0) {
            var nb = F.baitByBase(act.substring(11))
            rodUi.msg = (nb ? nb.name + '가 없어요. 낚시 상점에서 먼저 구매해 주세요.' : '보유한 미끼가 없어요.')
            rodUi.msgKind = 'err'
            playUiClick(0.8)
            return true
          }
          if (act.indexOf('buy:') === 0) {
            var bp = act.split(':')
            doShopBuy(bp[1], parseInt(bp[2], 10))
            return true
          }
          if (act.indexOf('upg:') === 0) {
            doShopUpgrade(parseInt(act.substring(4), 10))
            return true
          }
          if (act.indexOf('upgneed:') === 0) {
            var needLv = parseInt(act.substring(8), 10)
            var needRod = F.rodByLevel(needLv)
            var prevNeed = F.rodByLevel(needLv - 1)
            shop.msg = (prevNeed ? 'Lv.' + prevNeed.level + ' ' + prevNeed.name + '가 있어야 ' : '') + (needRod ? 'Lv.' + needRod.level + ' ' + needRod.name + '로 업그레이드할 수 있어요.' : '업그레이드할 수 없어요.')
            shop.msgKind = 'err'
            playUiClick(0.8)
            return true
          }
          return true
        }
        return false
      },
      mouseScrolled(mx, my, scrollX, scrollY) {
        if (mode === 'codex') {
          if (scrollY > 0) codex.scroll = clampInt(codex.scroll - 1, 0, codexMaxScroll())
          else if (scrollY < 0) codex.scroll = clampInt(codex.scroll + 1, 0, codexMaxScroll())
          return true
        }
        if (mode !== 'sell') return false
        if (scrollY > 0) sell.scroll = clampInt(sell.scroll - 1, 0, sellMaxScroll())
        else if (scrollY < 0) sell.scroll = clampInt(sell.scroll + 1, 0, sellMaxScroll())
        return true
      },
      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) { if (cancelSellConfirm()) return true; closeSellScreen(); return true }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },
      removed() { if (sell.screen === this) sell.screen = null },
      isPauseScreen() { return false }
    }, Text.of('낚시'))
    sell.screen = scr
    try {
      mc.setScreen(scr)
      playUiClick(1.05)
      return true
    } catch (eSet) {
      logOnce('sell_open', eSet)
      sell.screen = null
      return false
    }
  }

  try {
    NetworkEvents.dataReceived('fishing:sell_state', function (event) {
      safe('pkt_sell_state', function () { onSellStatePacket(event) })
    })
    NetworkEvents.dataReceived('fishing:shop_state', function (event) {
      safe('pkt_shop_state', function () { onShopStatePacket(event) })
    })
    NetworkEvents.dataReceived('fishing:codex_state', function (event) {
      safe('pkt_codex_state', function () { onCodexStatePacket(event) })
    })
    NetworkEvents.dataReceived('fishing:rod_state', function (event) {
      safe('pkt_rod_state', function () { onRodStatePacket(event) })
    })
    NetworkEvents.dataReceived('fishing:shop_open', function (event) {
      safe('pkt_shop_open', function () {
        if (sell.screen && mc.screen === sell.screen) switchMode('shop')
        else openFishingScreen('shop')
      })
    })
    NetworkEvents.dataReceived('fishing:codex_open', function (event) {
      safe('pkt_codex_open', function () {
        if (sell.screen && mc.screen === sell.screen) switchMode('codex')
        else openFishingScreen('codex')
      })
    })
    NetworkEvents.dataReceived(CH_CONTEST_HUD, function (event) {
      safe('pkt_contest_hud', function () { onContestHudPacket(event) })
    })
  } catch (eScrNet) { logOnce('screen_net_reg', eScrNet) }

  // QA·메뉴 카드용 다리 (global 새 키 없이 기존 FishingCore.cli 속성만 채운다)
  try {
    F.cli.openSell = function () { return openFishingScreen('sell') }
    F.cli.openShop = function () { return openFishingScreen('shop') }
    F.cli.openCodex = function () { return openFishingScreen('codex') }
    F.cli.openRod = function () { return openFishingScreen('rod') }
    F.cli.closeSell = function () { closeSellScreen(); return true }
    F.cli.isSellOpen = function () { return !!(sell.screen && mc.screen === sell.screen) }
    F.cli.mode = function () { return mode }
    F.cli.switchMode = function (m) { switchMode(m); return mode }
    F.cli.sellState = function () {
      return {
        loaded: sell.loaded,
        rows: sell.rows.slice(),
        count: sell.count,
        total: sell.total,
        balance: sell.balance,
        msg: sell.msg,
        msgKind: sell.msgKind,
        scroll: sell.scroll,
        busyUntil: sell.busyUntil
      }
    }
    F.cli.shopState = function () {
      return { loaded: shop.loaded, balance: shop.balance, rods: shop.rods, baits: shop.baits, msg: shop.msg, msgKind: shop.msgKind }
    }
    F.cli.codexState = function () {
      return { loaded: codex.loaded, rows: codex.rows.slice(), discovered: codex.discovered, total: codex.total, completed: codex.completed, filter: codexFilter, scroll: codex.scroll }
    }
    F.cli.setCodexFilter = function (f) { codexFilter = String(f || 'all'); codex.scroll = 0; return codexFilter }
    F.cli.rodState = function () {
      return { loaded: rodUi.loaded, equip: rodUi.equip, baits: rodUi.baits, rods: rodUi.rods, balance: rodUi.balance, msg: rodUi.msg, msgKind: rodUi.msgKind }
    }
    F.cli.minigame = function () { return mg }
    F.cli.setHold = function (h) { setHold(h); return mg ? mg.hold : null }
    F.cli.result = function () { return result }
  } catch (eCli) {}

  try {
    console.info(TAG + '클라 v2 준비 완료 — 원신식 장력 밀당 미니게임 · 미끼/낚싯대 툴팁 · 4탭 허브(판매/상점/낚싯대 커스텀/도감)')
  } catch (eI) {}
})()
