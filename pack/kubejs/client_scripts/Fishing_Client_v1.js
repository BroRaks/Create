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
//   · 장비 미니 배지(2027-01-01 · 18번 · 모노 다크 글래스 리디자인): 게이지 바로 위에 현재 낚싯대(Lv·이름) · 미끼(종류·잔여) · 장착 파츠 · 이번 입질에 실제 적용된
//     효과(포획·충전·감쇠 % · 줄 끊김 방지)를 반투명 다크 글래스 2줄 스트립(1px 하이라이트 보더 · 세로 구분자 · 컬러 도트)으로 보여 준다. 실제 패킷 값만 사용하고 미니게임 중에만 그린다.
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
  // HUD 편집(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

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
  var CH_ROD_ENHANCE = 'fishing:rod_enhance'
  var CH_PART_BUY = 'fishing:part_buy'
  var CH_PART_EQUIP = 'fishing:part_equip'
  var CH_PLAYER_PARTS = 'fishing:player_parts'
  var CH_RESYNC = 'fishing:minigame_resync'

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
  var finishArc = null  // 성공 결과 패킷 수신 직후 100%(60/60) 아크 마감 연출 { until, gradeId }
  // 2027-01-01 (18번) — 장비 미니 배지: 내 장착 파츠 중 fishing:player_parts 로 오는 찌·줄·바늘(릴은 rod_state.partsEquip 에만 있음)
  var badgeSelfParts = null
  var badgeRodReqAt = 0
  function requestResync(sid) {
    try { if (mc.player) mc.player.sendData(CH_RESYNC, { sid: String(sid || '') }); return true } catch (e1) { return false }
  }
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
      flashText: '',
      lastStateAt: 0,
      lastResyncAt: 0,
      finishAt: 0
    }
    result = null
    mouseHoldBtn[0] = false
    mouseHoldBtn[1] = false
    spaceHoldDown = false
    // 2027-01-01 (18번) — 장비 배지가 파츠(찌·릴·줄·바늘)까지 실제 장착값으로 보이도록, 아직 rod_state 를 못 받았으면 기존 채널로 한 번 요청한다
    try {
      if (!(rodUi.partsEquip && rodUi.partsEquip.reel)) {
        var nowRq = Date.now()
        if (nowRq - badgeRodReqAt > 8000) { badgeRodReqAt = nowRq; sendRodRequest() }
      }
    } catch (eBadgeRq) {}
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
      span: dNum(d, 'span', 1),
      rodK: dNum(d, 'rodK', 1),
      t0: dNum(d, 't0', 0),
      gain: dNum(d, 'gain', 1),
      patLevel: dNum(d, 'patLevel', 0),
      patSeed: Math.floor(dNum(d, 'patSeed', 0)),
      wallHalf: dNum(d, 'wallHalf', 0)
    }
    mg.params = params
    mg.mods = {
      boxMult: Math.max(0.5, dNum(d, 'boxMult', 1)),
      rodBoxMult: Math.max(0.5, dNum(d, 'rodBoxMult', dNum(d, 'boxMult', 1))),
      baitBoxMult: Math.max(0.5, dNum(d, 'baitBoxMult', 1)),
      chargeMult: Math.max(0.5, dNum(d, 'chargeMult', 1)),
      decayMult: Math.max(0.5, dNum(d, 'decayMult', 1)),
      lineSave: Math.floor(dNum(d, 'lineSave', 0))
    }
    // 2027-01-01 (18번) — 장비 배지는 시뮬레이션용 클램프(0.5) 전의 서버 원본 배율만 표시한다
    mg.rawMods = {
      boxMult: dNum(d, 'boxMult', 1),
      chargeMult: dNum(d, 'chargeMult', 1),
      decayMult: dNum(d, 'decayMult', 1),
      lineSave: Math.floor(dNum(d, 'lineSave', 0))
    }
    mg.introMs = Math.max(0, dNum(d, 'introMs', F.TENSION.introMs))
    var startP = F.clamp01(dNum(d, 'startProgress', F.TENSION.startProgress))
    // 2026-12-28 — 커서는 제일 왼쪽(cursorStart=0)에서 시작하고 박스도 왼쪽 벽(t0)에서 출발한다
    var cx = F.clamp01(dNum(d, 'cursorStart', F.TENSION.cursorStart))
    var halfEff = F.tensionHalf(params, mg.mods)
    mg.sim = { t: 0, x: cx, v: 0, zone: F.clampZone(F.zoneAt(params, 0), halfEff), progress: startP, inside: false, halfEff: halfEff }
    mg.roundStartAt = now + mg.introMs
    mg.startSoundPlayed = false
    stopReelSound()
    mg.lastSimAt = mg.roundStartAt
    mg.corrX = 0
    mg.tErr = 0
    mg.progErr = 0
    mg.roundActive = true
    mg.lastHoldSent = ''
    mg.lastInputAt = 0
    mg.lastStateAt = 0
    mg.lastResyncAt = 0
    mg.finishAt = 0
    if (now > mg.flashUntil) { mg.flashKind = ''; mg.flashText = '' }
  }

  // 서버 권위 상태 보정 — 100ms 패킷마다 커서를 덮어쓰고 속도를 0으로 꺾던 하드 스냅을 없앴다(뚝뚝 끊김 원인).
  //   패킷의 위치·진행도 차이는 '오차'로만 저장해 두고 stepSim 뒤 applyServerCorrections 가 천천히 흡수한다.
  //   sim.v 는 절대 리셋하지 않는다. |차이|가 아주 클 때(패킷 지연 등)만 즉시 맞춘다.
  //   ★ 2026-12-29 형락님 "한번씩 순간이동하는거같은데" — 0.6초 하드 스냅(물고기 바 zone 순간이동) 제거.
  //   서버 t 와의 오차는 mg.tErr 에 담아 두고 stepSim 이 매 프레임 초당 최대 T_SYNC_MAX_RATE 초만큼 흐름 속도를
  //   가감해 부드럽게 따라잡는다(역주행·점프 없음). 극단적 탈동기화(|오차| > T_SYNC_HARD_SNAP)만 즉시 맞춘다.
  function onStatePacket(event) {
    var d = eventData(event)
    if (!d || !mg || !mg.roundActive || !mg.sim || !mg.params) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var now = Date.now()
    if (now < mg.roundStartAt) return
    mg.lastStateAt = now
    var stT = dNum(d, 't', 0) / 1000
    var tDiff = stT - mg.sim.t
    if (Math.abs(tDiff) > T_SYNC_HARD_SNAP) { mg.sim.t = Math.max(0, stT); mg.tErr = 0 }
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
    } else if (kind === 'linesave') {
      mg.flashUntil = now + 900
      mg.flashKind = 'good'
      mg.flashText = '줄 끊김 방지! 1회 구제'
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
    // 성공이면 서버 결과 패킷을 받은 지금 100%(60/60 아크)로 마감 연출을 잠깐 보여 준다 — C-3
    if (outcome !== 'fail') finishArc = { until: now + 700, gradeId: dStr(d, 'grade', 'common') }
    mg = null
    stopReelSound()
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
  //   t = 클라 로컬 시뮬레이션 시각(ms) — 서버 onInputPacket 지연 보정(되감기)에 쓴다(C-3).
  function sendHoldState(force) {
    if (!mg || !mg.roundActive) return false
    if (screenOpen()) return false
    if (!mc.player) return false
    var key = mg.hold ? '1' : '0'
    if (!force && mg.lastHoldSent === key) return false
    var now = Date.now()
    var localT = Math.max(0, Math.round((mg.sim ? mg.sim.t : 0) * 1000))
    try {
      mc.player.sendData(CH_INPUT, { sid: mg.sid, round: 0, hold: mg.hold ? 1 : 0, t: localT })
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
    stopReelSound()
    try { if (mc.player) mc.player.sendData(CH_CANCEL, { sid: sid }) } catch (e1) {}
  }

  // 시각 동기 보정 상수 — 2026-12-29
  var T_SYNC_HARD_SNAP = 5.0   // 초 — 이보다 큰 탈동기화는 비정상으로 보고 즉시 맞춘다(안전장치)
  var T_SYNC_MAX_RATE = 0.45   // 초/초 — 시각 오차 흡수 최대 속도. 프레임 시간 흐름은 0.55~1.45배 안에서만 변한다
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
    // 시각 오차(tErr) 흡수 — 이번 프레임 보정량을 ±T_SYNC_MAX_RATE·dt 로 잘라 sim.t 에 먼저 반영한다.
    //   · tErr > 0 (클라가 서버보다 늦음): 시간이 조금 더 빨리 흐른다(최대 1.45배)
    //   · tErr < 0 (클라가 서버보다 빠름): 시간이 조금 느리게 흐른다(최소 0.55배) — 절대 뒤로 가지 않는다(역주행 금지)
    //   · 보정을 서브스텝 전에 넣어 F.stepTension 이 같은 프레임에 zone·inside 를 다시 계산하게 한다
    //     (프레임 끝에서 sim.t 만 옮기고 zone 을 다음 프레임에야 갱신하면 그 프레임에 순간이동처럼 보인다).
    if (mg.tErr) {
      var tCap = T_SYNC_MAX_RATE * dt
      var tCorr = mg.tErr > tCap ? tCap : (mg.tErr < -tCap ? -tCap : mg.tErr)
      if (tCorr) {
        var tNew = Math.max(0, mg.sim.t + tCorr)
        mg.tErr = mg.tErr - (tNew - mg.sim.t)
        mg.sim.t = tNew
        if (Math.abs(mg.tErr) < 0.0005) mg.tErr = 0
      }
    }
    var rem = dt
    while (rem > 0.0001) {
      var step = rem > 0.025 ? 0.025 : rem
      rem -= step
      F.stepTension(mg.params, mg.sim, mg.hold, step, mg.mods)
    }
    applyServerCorrections(dt)
    // 릴 감는 소리 — hold 중일 때만 140ms 쿨다운으로 (tick·렌더 양쪽에서 stepSim 을 불러도 쿨다운이 중복을 막는다)
    if (mg.hold) playReelSound(mg.sim.progress, !!mg.sim.inside, now)
    else reelSoundAt = 0
  }
  // 서버 보정 오차를 매 프레임 조금씩 흡수 — 위치(초당 8배)·진행도(10배) 지수 수렴. sim.v 는 건드리지 않는다.
  //   시각(tErr) 흡수는 zone 재계산과 같은 프레임에 이뤄져야 하므로 stepSim 이 서브스텝 전에 직접 처리한다.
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
            stopReelSound()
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
          if (now < mg.roundStartAt) return
          // M-4 — 상태 패킷이 0.7초 넘게 끊기거나 시간 제한을 넘겼는데 결과가 없으면 서버에 재요청(최소 0.5초 간격)
          var lastSeen = mg.lastStateAt > mg.roundStartAt ? mg.lastStateAt : mg.roundStartAt
          var stateStale = now - lastSeen > 700
          var overTime = now > mg.roundStartAt + mg.params.timeLimit + 1200
          if ((stateStale || overTime) && now - mg.lastResyncAt > 500) {
            mg.lastResyncAt = now
            requestResync(mg.sid)
          }
          if (now > mg.roundStartAt + mg.params.timeLimit + 9000) { mg = null; stopReelSound(); return }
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
        stopReelSound()
        result = null
        mouseHoldBtn[0] = false
        mouseHoldBtn[1] = false
        spaceHoldDown = false
        jumpLatchOn = false
        clearSyncedPlayerParts()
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

  // ══════════════════════════════════════════════════════════════
  // HUD 편집(2026-12-30) — 낚시 미니게임 · 포획 결과 · 낚시대회 현황
  //   기본값(dx=dy=0 · scale=1)이면 getOffset.active=false → beginPose 가 아무것도 안 해 기존과 0px 동일.
  // ══════════════════════════════════════════════════════════════
  function heEditing() {
    return !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
  }
  function heOffset(id, sw, sh) {
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      try { return HudEditApi.getOffset(id, sw, sh) } catch (eO) { return null }
    }
    return null
  }
  // 반환 — -1: 숨김 · 1: pose 켜짐 · 0: pose 없음(기본 자리)
  function hePoseBegin(g, id, sw, sh, box) {
    var off = heOffset(id, sw, sh)
    if (off && off.hidden) return -1
    if (off && off.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      return HudEditApi.beginPose(g, id, box.x, box.y, box.w, box.h) ? 1 : 0
    }
    return 0
  }
  function hePoseEnd(g, flag) {
    if (flag === 1 && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eP) {} }
  }
  // 미니게임 HUD 기본 박스 — 바늘 위 끝 ~ 메달리온·안내 줄 아래 끝 (가로는 캡슐 게이지 폭, 화면 중앙)
  function minigameBounds(sw, sh) {
    var barW = clampNum(Math.round(sw * 0.478), 200, 480)
    var barH = Math.max(10, Math.round(sh * 0.027))
    var barX = Math.round((sw - barW) / 2)
    var barCy = Math.round(sh * 0.471)
    var needleH = barH * (168 / 64)
    var top = Math.round(barCy - needleH / 2)
    var medD = Math.max(16, Math.round(sh * 0.105))
    var medCy = Math.round(sh * 0.571)
    var medBottom = medCy + Math.round(medD / 2)
    var guideY = Math.round(sh * 0.641)
    var guideScale = clampNum(sh * 0.0031, 0.9, 1.6)
    var guideH = Math.ceil(9 * guideScale)
    var bottom = medBottom > guideY + guideH ? medBottom : guideY + guideH
    if (bottom < top + 20) bottom = top + 20
    return { x: barX, y: top, w: barW, h: bottom - top }
  }
  // 포획 결과 카드 (하단 중앙 · PANEL_BOTTOM 90 위 · 78 높이)
  function resultBounds(sw, sh) {
    var w = Math.min(244, Math.max(150, Math.round(sw - 10)))
    var h = 78
    return { x: Math.round((sw - w) / 2), y: Math.round(sh - PANEL_BOTTOM - h), w: w, h: h }
  }
  // 낚시대회 현황판 (오른쪽 위 · 150 폭)
  function contestBounds(sw, sh) {
    var HP = 6, ROWH = 11, W = 150
    var rows = (contestHud && contestHud.rows) ? contestHud.rows : []
    var nRow = rows.length > 0 ? rows.length : 1
    var bodyH = 32 + nRow * ROWH
    var H = bodyH + 6 + 11 + HP
    var x = sw - W - 6
    if (x < 4) x = 4
    var y = Math.round(sh * 0.10)
    if (y < 4) y = 4
    if (y + H > sh - 4) y = Math.max(4, sh - 4 - H)
    return { x: x, y: y, w: W, h: H }
  }
  // HUD 편집 중 실사용 데이터가 없을 때 보여 주는 데모 미리보기 (실제 그리기 함수를 그대로 쓴다)
  function demoMinigameState() {
    return {
      roundActive: true,
      roundStartAt: Date.now() - 3000,
      flashUntil: 0, flashKind: '', flashText: '',
      params: {},
      // 2027-01-01 (18번) — 장비 배지 데모 값: Lv.6 성운의 낚싯대 · 황금 떡밥 12 · 파츠(형광 전자찌·티타늄 토너먼트 릴·티타늄 코팅줄·티타늄 마스터 훅) 실제 배율
      rodLevel: 6, rodName: '성운의 낚싯대', baitName: '황금 떡밥', baitLeft: 12,
      demoParts: { bobber: 'bobber_led', reel: 'reel_titanium', line: 'line_titanium', hook: 'hook_titanium' },
      mods: { boxMult: 2.22784, rodBoxMult: 1.888, baitBoxMult: 1.18, chargeMult: 1.848, decayMult: 0.501294, lineSave: 3 },
      sim: { t: 3, x: 0.43, v: 0, zone: 0.52, progress: 0.62, inside: true, halfEff: 0.13 }
    }
  }
  function demoResultState(now) {
    return {
      outcome: 'caught', reason: '', reasonText: '',
      fishName: '무지개송어', fishId: '', gradeId: 'rare', gradeName: '희귀',
      sizeCm: 52.4, weightKg: 2.38, tier: 'big', price: 14800,
      perfect: false, record: true, first: false, discovered: 0, totalSpecies: 0,
      firstBonus: 0, worldRecord: false, worldSize: 0, completed: false, completePaid: 0,
      startAt: now, hideAt: now + 600000
    }
  }
  function demoContestState(now) {
    return {
      active: true, mode: 'weight', label: '총합 무게', remainMs: 185000, at: now,
      rows: [
        { rank: 1, name: '연두', value: '4.82kg', fish: '', count: 3 },
        { rank: 2, name: '형락', value: '3.91kg', fish: '', count: 3 },
        { rank: 3, name: '민수', value: '2.15kg', fish: '', count: 2 }
      ],
      total: 3, myRank: 2, myCount: 3, myText: '3.91kg'
    }
  }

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
  // ── 장비 미니 배지 (2027-01-01 · 18번 → 모노 다크 글래스 리디자인) — 게이지 바로 위, 바늘 위 끝과 겹치지 않는 자리 ──
  //   실제 패킷 값만 표시한다(가짜 효과·없는 수치 0):
  //     · fishing:minigame_start → rodLevel · rodName · baitName · baitLeft
  //     · fishing:minigame_round → mods.boxMult · chargeMult · decayMult · lineSave (이번 입질에 실제로 적용된 배율)
  //     · fishing:rod_state.partsEquip · fishing:player_parts → 현재 장착 파츠(찌·릴·낚싯줄·바늘)
  //   · 모노 다크 글래스(ESC-A · CH-B · PF-A 계열): 옵시디언 반투명 유리 바탕(rgb 14,18,25 · α 0.68) + 1px 흰색 하이라이트 보더·
  //     상단 광택 + 은은한 라운드 + 1px 세로 구분자 · 작은 컬러 도트(역할·등급·효과) · 라벨(소프트 그레이)+값(화이트/민트/골드) 타이포.
  //   · 완전 검정(rgb<4) 금지: 바탕·그림자까지 모든 색의 RGB ≥ 5 → 밝은 바다/설원 위에서도 검정 뭉개짐 없이 또렷하게 읽힌다.
  //   · 텍스처 없이 fillRect + 글자만 사용 · drawMinigame 의 HudEdit pose 안에서 그려 숨김·이동·배율을 게이지와 똑같이 따른다.
  //   · 미니게임(mg) 중에만 호출된다 — 결과 배너·대회 현황·평상시 HUD 에는 그리지 않는다.
  //   · 2027-01-01 (18번 후속) 컴팩트 — 글씨 스케일 약 21~22% 축소(0.62~1.1 → 0.50~0.86), 스트립 높이·좌우/상하 패딩·구분자 간격을
  //     함께 줄여 2줄 블록 높이 약 -27%(480×270 26 → 19px) · 폭 약 -22%(최장 ~320 → ~246px). 디자인 요소(유리·보더·광택·구분자·도트·2줄 균형)·문구·값은 그대로.
  // ══════════════════════════════════════════════════════════
  var BD_BODY = (0xAD0E1219 | 0)       // 옵시디언 유리 바탕 rgb(14,18,25) α 0.68 — 반투명
  var BD_SHADOW = (0x4D0E121C | 0)     // 아래 1px 소프트 그림자 rgb(14,18,28) α 0.30
  var BD_SHEEN = (0x24FFFFFF | 0)      // 상단 1px 유리 광택 (흰색 α 0.14)
  var BD_REFLECT = (0x0CFFFFFF | 0)    // 하단 1px 은은한 반사 (흰색 α 0.05)
  var BD_BORDER = (0x38FFFFFF | 0)     // 1px 외곽 하이라이트 보더 (흰색 α 0.22)
  var BD_DIVIDER = (0x26FFFFFF | 0)    // 1px 세로 구분자 (흰색 α 0.15)
  var BD_WHITE = (0xFFF5F7FA | 0)      // 값·장비 이름
  var BD_SOFT = (0xFFD5DCE8 | 0)       // 라벨·단위 (밝은 배경에서도 읽히는 소프트 그레이)
  var BD_GOLD = (0xFFF8D48C | 0)       // 낚싯대 Lv · 강조
  var BD_MINT_DOT = (0xFF6EE7B7 | 0)
  var BD_MINT_TX = (0xFFB5F5D8 | 0)    // 좋은 효과 값
  var BD_RED_DOT = (0xFFFF9C9C | 0)
  var BD_RED_TX = (0xFFFFCECE | 0)     // 나쁜 효과 값
  var BD_AQUA = (0xFF8FE2FF | 0)
  var BD_ROLE_DOT = { bobber: (0xFFFF9E94 | 0), reel: (0xFFF2C879 | 0), line: (0xFF8FE2FF | 0), hook: (0xFFE6E0D0 | 0) }
  function badgePct(v) {
    var n = Math.round((Number(v) - 1) * 100)
    if (!isFinite(n) || n === 0) return ''
    return (n > 0 ? '+' : '') + String(n) + '%'
  }
  function badgeBaitColor(name) {
    try {
      var arr = (F && F.BAITS) ? F.BAITS : null
      if (arr) {
        for (var i = 0; i < arr.length; i++) {
          if (String(arr[i].name) === String(name)) {
            var t = Math.floor(Number(arr[i].tier) || 1)
            if (t >= 5) return (0xFFD8A8FF | 0)
            if (t === 4) return (0xFFFFC078 | 0)
            if (t === 3) return BD_AQUA
            if (t === 2) return BD_GOLD
            return (0xFF7FE3A8 | 0)
          }
        }
      }
    } catch (e0) {}
    return BD_AQUA
  }
  // 장착 파츠 base — rod_state.partsEquip(4종 전부) 우선, 없으면 player_parts 로 받은 찌·줄·바늘
  function badgePartBase(kind, m) {
    if (m && m.demoParts) return String(m.demoParts[kind] || '')
    var eq = (rodUi && rodUi.partsEquip) ? rodUi.partsEquip : null
    if (eq && eq[kind]) return String(eq[kind])
    if (badgeSelfParts && badgeSelfParts[kind]) return String(badgeSelfParts[kind])
    return ''
  }
  // 배지 세그먼트 — runs(색이 다른 글자 조각) + dot(작은 컬러 도트). 실제 패킷 값만.
  function gearBadgeChips(m) {
    var chips = []
    var i
    var rl = Math.floor(Number(m.rodLevel) || 0)
    var rn = String(m.rodName === undefined || m.rodName === null ? '' : m.rodName)
    if (rl >= 1 && rn) chips.push({ runs: [{ s: 'Lv.' + String(rl), col: BD_GOLD }, { s: ' ', col: BD_GOLD }, { s: rn, col: BD_WHITE }], dot: BD_GOLD })
    else if (rn) chips.push({ runs: [{ s: rn, col: BD_WHITE }], dot: BD_GOLD })
    var bn = String(m.baitName === undefined || m.baitName === null ? '' : m.baitName)
    if (bn) {
      var bl = Math.floor(Number(m.baitLeft) || 0)
      if (bl > 0) chips.push({ runs: [{ s: bn, col: BD_WHITE }, { s: ' ×' + String(bl), col: BD_SOFT }], dot: badgeBaitColor(bn) })
      else chips.push({ runs: [{ s: bn, col: BD_WHITE }, { s: ' · 마지막', col: BD_GOLD }], dot: badgeBaitColor(bn) })
    } else {
      chips.push({ runs: [{ s: '미끼 없음', col: BD_SOFT }], dot: (0xFF8C97A9 | 0) })
    }
    var kinds = ['bobber', 'reel', 'line', 'hook']
    for (i = 0; i < kinds.length; i++) {
      var kd = kinds[i]
      var base = badgePartBase(kd, m)
      if (!base) continue
      var def = null
      try { def = F.partOf(base) } catch (eP) { def = null }
      var pname = def ? String(def.name || '') : ''
      if (!pname) continue
      chips.push({ runs: [{ s: pname, col: BD_WHITE }], dot: BD_ROLE_DOT[kd] || BD_WHITE })
    }
    var mods = m.rawMods || m.mods || null
    if (mods) {
      var pb = badgePct(mods.boxMult)
      if (pb) {
        var gb = pb.charAt(0) === '+'
        chips.push({ runs: [{ s: '포획 ', col: BD_SOFT }, { s: pb, col: gb ? BD_MINT_TX : BD_RED_TX }], dot: gb ? BD_MINT_DOT : BD_RED_DOT })
      }
      var pc = badgePct(mods.chargeMult)
      if (pc) {
        var gc = pc.charAt(0) === '+'
        chips.push({ runs: [{ s: '충전 ', col: BD_SOFT }, { s: pc, col: gc ? BD_MINT_TX : BD_RED_TX }], dot: gc ? BD_MINT_DOT : BD_RED_DOT })
      }
      var pd = badgePct(mods.decayMult)
      if (pd) {
        var gd = pd.charAt(0) !== '+'
        chips.push({ runs: [{ s: '감쇠 ', col: BD_SOFT }, { s: pd, col: gd ? BD_MINT_TX : BD_RED_TX }], dot: gd ? BD_MINT_DOT : BD_RED_DOT })
      }
      var ls = Math.floor(Number(mods.lineSave) || 0)
      if (ls > 0) chips.push({ runs: [{ s: '줄 끊김 방지 ', col: BD_SOFT }, { s: String(ls) + '회', col: BD_MINT_TX }], dot: BD_AQUA })
    }
    return chips
  }
  function drawBadgeLabel(g, font, str, x, y, sc, col) {
    if (!str) return
    if (Math.abs(sc - 1) < 0.01) {
      drawStr(g, font, str, Math.round(x), Math.round(y), col, true)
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
      drawStr(g, font, str, 0, 0, col, true)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawStr(g, font, str, Math.round(x), Math.round(y), col, true)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }
  // ── 모노 다크 글래스 판 그리기 (PF-A pfRound/pfRing 과 같은 행 단위 방식 · 텍스처 0) ──
  function badgeRowInset(i, h, r) {
    if (r <= 0) return 0
    var rr = Math.min(r, h / 2)
    var dy = 0
    if (i < rr) dy = rr - (i + 0.5)
    else if (i >= h - rr) dy = (i + 0.5) - (h - rr)
    else return 0
    var t = rr * rr - dy * dy
    if (t <= 0) return rr
    return rr - Math.sqrt(t)
  }
  function badgeRound(g, x, y, w, h, r, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75) { fillRect(g, x, y, w, h, col); return }
    for (var i = 0; i < h; i++) {
      var ins = Math.round(badgeRowInset(i, h, rad))
      if (w - ins * 2 <= 0) continue
      fillRect(g, x + ins, y + i, w - ins * 2, 1, col)
    }
  }
  function badgeRing(g, x, y, w, h, r, t, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var th = Math.max(1, Math.round(Number(t) || 1))
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75) {
      fillRect(g, x, y, w, th, col); fillRect(g, x, y + h - th, w, th, col)
      fillRect(g, x, y, th, h, col); fillRect(g, x + w - th, y, th, h, col)
      return
    }
    var ih = h - th * 2
    var iw = w - th * 2
    var irad = Math.max(0, rad - th)
    for (var i = 0; i < h; i++) {
      var o = Math.round(badgeRowInset(i, h, rad))
      var j = i - th
      var hasIn = (j >= 0 && j < ih && iw > 0)
      var a0 = x + o
      var a1 = x + w - o
      if (!hasIn) { fillRect(g, a0, y + i, a1 - a0, 1, col); continue }
      var oi = Math.round(badgeRowInset(j, ih, irad))
      var b0 = x + th + oi
      var b1 = x + w - th - oi
      if (b0 > a0) fillRect(g, a0, y + i, b0 - a0, 1, col)
      if (a1 > b1) fillRect(g, b1, y + i, a1 - b1, 1, col)
    }
  }
  // 작은 컬러 마커 — PF-A 섹션 사각 마커와 같은 3px / 2px 고체 사각, (x, y) 왼쪽 위 기준
  function badgeDot(g, x, y, d, col) {
    if (d >= 3) fillRect(g, x, y, 3, 3, col)
    else fillRect(g, x, y, 2, 2, col)
  }
  function drawGearBadges(g, font, sw, sh, m, demoM) {
    if (!m) return false
    var chips = gearBadgeChips(m)
    if (!chips || chips.length < 1) return false
    // 2027-01-01 (18번 후속) 컴팩트 — 글씨 스케일·패딩·간격·마커를 한 단계씩 줄인다(작은 해상도 바닥값 유지, 전 항목 정수 px)
    var bs = clampNum(sh * 0.00208, 0.50, 0.86)
    var padY = Math.max(2, Math.round(2.6 * bs))
    var glyphH = Math.ceil(8 * bs)
    var stripH = glyphH + padY * 2
    var dotD = Math.max(2, Math.round(3 * bs))
    var dotGap = Math.max(1, Math.round(1.8 * bs))
    var stripPad = Math.max(3, Math.round(4 * bs))
    var divGap = Math.max(1, Math.round(2 * bs))
    var divW = divGap * 2 + 1
    var gapY = Math.max(1, Math.round(1.5 * bs))
    var rad = Math.max(2, Math.min(4, Math.round(stripH * 0.34)))
    var divH = Math.max(4, glyphH - 2)
    var divY = Math.floor((stripH - divH) / 2)
    var barW = clampNum(Math.round(sw * 0.478), 200, 480)
    var maxW = Math.round(barW * 1.16)
    if (maxW < 160) maxW = 160
    if (maxW > sw - 8) maxW = sw - 8
    if (maxW < 120) return false
    var contentLimit = maxW - stripPad * 2
    // 세그먼트 폭 — 도트 + 글자 조각 폭 합. 한 세그먼트가 가용 폭을 넘으면 그 세그먼트만 축소
    var segs = []
    var i, k
    for (i = 0; i < chips.length; i++) {
      var ch = chips[i]
      var rawW = 0
      for (k = 0; k < ch.runs.length; k++) {
        ch.runs[k].w0 = tw(font, ch.runs[k].s)
        rawW += ch.runs[k].w0
      }
      if (!(rawW > 0)) continue
      var sc = bs
      var avail = contentLimit - dotD - dotGap
      if (rawW * sc > avail && avail > 0) {
        sc = avail / rawW
        if (sc < 0.4) sc = 0.4
      }
      ch.sc = sc
      ch.w = dotD + dotGap + Math.ceil(rawW * sc)
      segs.push(ch)
    }
    if (segs.length < 1) return false
    // 줄 나눔 — 구분자(divGap+1px+divGap) 포함 폭으로 채운다
    var rows = []
    var cur = []
    var curW = 0
    for (i = 0; i < segs.length; i++) {
      var sg = segs[i]
      var addW = (cur.length > 0 ? divW : 0) + sg.w
      if (cur.length > 0 && curW + addW > contentLimit) {
        rows.push({ items: cur, w: curW })
        cur = []
        curW = 0
        addW = sg.w
      }
      cur.push(sg)
      curW += addW
    }
    if (cur.length > 0) rows.push({ items: cur, w: curW })
    // 두 줄이면 한쪽에 외톨이 세그먼트가 쏠리지 않게 균형 분할 (양쪽 모두 가용 폭 이하일 때만)
    if (rows.length === 2 && segs.length > 2) {
      var best = null
      var prefix = []
      var acc = 0
      for (i = 0; i < segs.length; i++) {
        if (i > 0) acc += divW
        acc += segs[i].w
        prefix.push(acc)
      }
      var totalC = prefix[segs.length - 1]
      var k2, wA, wB, bal
      for (k2 = 0; k2 < segs.length - 1; k2++) {
        wA = prefix[k2]
        wB = totalC - prefix[k2] - divW
        if (wA > contentLimit || wB > contentLimit) continue
        bal = Math.abs(wA - wB)
        if (best === null || bal < best.bal) best = { k: k2, wA: wA, wB: wB, bal: bal }
      }
      if (best) {
        rows = [{ items: segs.slice(0, best.k + 1), w: best.wA }, { items: segs.slice(best.k + 1), w: best.wB }]
      }
    }
    // 바늘 위 끝 — minigameBounds 와 같은 식. 배지 줄은 이 위(topY 위)에만 그린다 → 게이지·바늘·메달리온·안내문과 겹침 0
    var barH = Math.max(10, Math.round(sh * 0.027))
    var barCy = Math.round(sh * 0.471)
    var needleH = barH * (168 / 64)
    var topY = Math.round(barCy - needleH / 2)
    var gapTop = Math.max(4, Math.round(5 * bs))   // 바늘 위 끝과 안전 간격 — 컴팩트에서도 4px 바닥 유지(그림자까지 겹침 0)
    var maxH = topY - gapTop - 2
    while (rows.length > 1 && (rows.length * stripH + (rows.length - 1) * gapY) > maxH) rows.pop()
    var totalH = rows.length * stripH + (rows.length - 1) * gapY
    if (totalH > maxH) return false
    var y0 = topY - gapTop - totalH
    if (y0 < 2) return false
    var r, c, rx, ry, rowW, items, item, cx, dx, tx, ty, run, dotTop, innerX, innerW
    for (r = 0; r < rows.length; r++) {
      items = rows[r].items
      rowW = rows[r].w + stripPad * 2
      rx = Math.round(sw / 2 - rowW / 2)
      if (rx < 2) rx = 2
      if (rx + rowW > sw - 2) rx = sw - 2 - rowW
      ry = y0 + r * (stripH + gapY)
      // 1px 아래 소프트 그림자 → 옵시디언 반투명 유리판(라운드) → 상단 광택·하단 반사 → 1px 하이라이트 보더
      badgeRound(g, rx, ry + 1, rowW, stripH, rad, BD_SHADOW)
      badgeRound(g, rx, ry, rowW, stripH, rad, BD_BODY)
      innerX = rx + rad + 1
      innerW = rowW - (rad + 1) * 2
      if (innerW > 0) {
        fillRect(g, innerX, ry + 1, innerW, 1, BD_SHEEN)
        fillRect(g, innerX, ry + stripH - 2, innerW, 1, BD_REFLECT)
      }
      badgeRing(g, rx, ry, rowW, stripH, rad, 1, BD_BORDER)
      cx = rx + stripPad
      for (c = 0; c < items.length; c++) {
        item = items[c]
        if (c > 0) fillRect(g, cx - divGap - 1, ry + divY, 1, divH, BD_DIVIDER)
        dotTop = ry + Math.round((stripH - dotD) / 2)
        badgeDot(g, cx, dotTop, dotD, item.dot)
        tx = cx + dotD + dotGap
        ty = ry + padY
        for (k = 0; k < item.runs.length; k++) {
          run = item.runs[k]
          drawBadgeLabel(g, font, run.s, tx, ty, item.sc, run.col)
          tx += run.w0 * item.sc
        }
        cx += item.w + divW
      }
    }
    return true
  }

  function drawMinigame(g, font, sw, sh, now, demoM) {
    var m = demoM || mg
    if (!m || !m.roundActive || !m.sim || !m.params) return
    // 렌더 프레임 dt 물리 스텝 — 커서·존·진행도가 화면 주사율대로 갱신된다(60~240fps)
    if (!demoM) stepSim(now)
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 없음(0px 동일)
    var hePose = hePoseBegin(g, 'fishing_minigame', sw, sh, minigameBounds(sw, sh))
    if (hePose < 0) return
    try {
      drawMinigameBody(g, font, sw, sh, now, demoM)
      // 2027-01-01 (18번) — 게이지 위 장비 미니 배지(실제 패킷 값만) · 텍스처 누락 폴백에서도 표시
      try { drawGearBadges(g, font, sw, sh, m, demoM) } catch (eBadge) { logOnce('gear_badge', eBadge) }
    } finally {
      hePoseEnd(g, hePose)
    }
  }
  function drawMinigameBody(g, font, sw, sh, now, demoM) {
    var m = demoM || mg
    if (!texReady('track') || !texReady('medBase')) { drawMinigameFallback(g, font, sw, sh, now, demoM); return }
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
    // 초록 포획 막대는 트랙 [barX, barX + barW] 안쪽으로 엄격히 클램프 — 반동·지연·고배율 장비에서도 1px도 밖으로 나가지 않는다
    var halfEff = sim.halfEff
    var barR = barX + barW
    var zwRaw = 2 * halfEff * barW
    var zw = Math.max(barH * 1.1, zwRaw)
    if (zw > barW) zw = barW
    var zx = barX + (sim.zone - halfEff) * barW + (zwRaw - zw) / 2
    if (zx < barX) zx = barX
    if (zx + zw > barR) zx = barR - zw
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
    //    ★ C-3: 클라 표시 아크는 59/60(0.985)에서 멈춘다. 서버 성공 결과 패킷(CH_RESULT)이 와야 100%(60/60)로 마감.
    drawMedallion(g, sw, sh, clampNum(Math.floor(F.clamp01(sim.progress) * 60), 0, 59), calm)
    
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

  //   메달리온 그리기 공용 — frame 0..60 (60 = 100% 마감). gold=true 금빛 아크, false 코랄 톤.
  function drawMedallion(g, sw, sh, frame, gold) {
    var medD = Math.max(16, Math.round(sh * 0.105))
    var medCy = Math.round(sh * 0.571)
    var medX = Math.round(sw / 2 - medD / 2)
    var medY = Math.round(medCy - medD / 2)
    if (!texReady('medBase') || !texReady('medTrack')) return false
    blitTex(g, 'medBase', medX, medY, medD, medD, 1)
    blitTex(g, 'medTrack', medX, medY, medD, medD, 1)
    var fr = clampNum(Math.floor(Number(frame) || 0), 0, 60)
    var au = (fr % 8) * 128
    var av = Math.floor(fr / 8) * 128
    blitUV(g, gold ? 'atlasGold' : 'atlasCoral', medX, medY, medD, medD, au, av, 128, 128, 1)
    blitTex(g, 'hook', medX, medY, medD, medD, 1)
    return true
  }
  // PNG 텍스처를 못 읽으면(리소스 누락 등) 미니게임이 보이지 않게 죽지 않도록 단순 도형 HUD 로 대체한다.
  function drawMinigameFallback(g, font, sw, sh, now, demoM) {
    var m = demoM || mg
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
    var zwRaw = halfEff * 2 * w
    var zw = Math.max(4, Math.round(zwRaw))
    if (zw > w) zw = w
    var zx = Math.round(x + (sim.zone - halfEff) * w + (zwRaw - zw) / 2)
    if (zx < x) zx = x
    if (zx + zw > x + w) zx = x + w - zw
    var zcol = (inside || preparing) ? (0xFFFFD94A | 0) : (0xFFFF7A7A | 0)
    fillRect(g, zx, barY, zw, barH, fadeColor(zcol, 0.32))
    var cx = Math.round(x + F.clamp01(sim.x) * w)
    fillRect(g, cx - 1, barY - 5, 3, barH + 10, (inside || preparing) ? (0xFFFFFFFF | 0) : (0xFFFF9A8A | 0))
    fillRect(g, x, barY + barH + 4, w, 3, (0x88000000 | 0))
    var shownProg = F.clamp01(sim.progress); if (shownProg > 0.985) shownProg = 0.985
    fillRect(g, x, barY + barH + 4, Math.round(w * shownProg), 3, inside ? C.greenHi : C.red)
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

  function drawResult(g, font, sw, sh, now, demoR) {
    var r = demoR || result
    if (!r) return
    if (now > r.hideAt) { if (!demoR) result = null; return }
    var heBoxR = resultBounds(sw, sh)
    var hePoseR = hePoseBegin(g, 'fishing_result', sw, sh, heBoxR)
    if (hePoseR < 0) return
    try {
      drawResultBody(g, font, sw, sh, now, r)
    } finally {
      hePoseEnd(g, hePoseR)
    }
  }
  function drawResultBody(g, font, sw, sh, now, r) {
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
  function drawContestHud(g, font, sw, sh, now, demoC) {
    var ch = demoC || contestHud
    if (!ch.active) return
    var rem = ch.remainMs - (now - ch.at)
    if (rem < 0) rem = 0
    var rows = ch.rows || []
    var HP = 6, ROWH = 11, W = 150
    var nRow = rows.length > 0 ? rows.length : 1
    var bodyH = 32 + nRow * ROWH
    var H = bodyH + 6 + 11 + HP
    var x = sw - W - 6
    if (x < 4) x = 4
    var y = Math.round(sh * 0.10)
    if (y < 4) y = 4
    if (y + H > sh - 4) y = Math.max(4, sh - 4 - H)
    var hePoseC = hePoseBegin(g, 'fishing_contest', sw, sh, { x: x, y: y, w: W, h: H })
    if (hePoseC < 0) return
    try {
      drawContestHudBody(g, font, x, y, W, H, HP, ROWH, bodyH, rem, rows, ch)
    } finally {
      hePoseEnd(g, hePoseC)
    }
  }
  function drawContestHudBody(g, font, x, y, W, H, HP, ROWH, bodyH, rem, rows, ch) {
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
    var modeTxt = ch.label || (ch.mode === 'size' ? '단일 최대 크기' : '총합 무게')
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
    if (ch.myRank >= 1 && ch.myRank <= 5) {
      footTxt = '내 순위 ' + ch.myRank + '위 · ' + ch.myText + ' (' + ch.myCount + '마리)'
      footCol = (0xFFFFE58A | 0)
    } else if (ch.myRank > 5) {
      footTxt = '내 순위 ' + ch.myRank + '위 · ' + ch.myText + ' (' + ch.myCount + '마리)'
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
    var sw = size.w, sh = size.h
    var heEd = heEditing()
    if (mg) drawMinigame(g, font, sw, sh, now)
    else if (finishArc) {
      // 서버 성공 결과 패킷 직후 100%(60/60) 메달리온 마감 연출 — C-3
      if (now > finishArc.until) finishArc = null
      else {
        var fa = (finishArc.until - now) / 700
        if (fa < 0) fa = 0
        if (fa > 1) fa = 1
        var hePoseF = hePoseBegin(g, 'fishing_minigame', sw, sh, minigameBounds(sw, sh))
        if (hePoseF >= 0) {
          try {
            var prevA = blendBegin(fa)
            drawMedallion(g, sw, sh, 60, true)
            blendEnd(prevA)
          } finally {
            hePoseEnd(g, hePoseF)
          }
        }
      }
    } else if (heEd) {
      // HUD 편집 중 — 미니게임 중이 아니어도 자리·크기를 볼 수 있게 데모 미리보기
      drawMinigame(g, font, sw, sh, now, demoMinigameState())
    }
    if (result) drawResult(g, font, sw, sh, now)
    else if (heEd) drawResult(g, font, sw, sh, now, demoResultState(now))
    if (contestHud.active) drawContestHud(g, font, sw, sh, now)
    else if (heEd) drawContestHud(g, font, sw, sh, now, demoContestState(now))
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
    var rodBaseDef = F.rodOf(id)
    if (rodBaseDef && rodBaseDef.level > 0) {
      // 낚싯대 Lv.1~10 — 스택 custom_data fish_rod_lv 를 읽어 2줄 툴팁('Lv.X <이름>')
      var rtag = null
      try { rtag = fishTagOf(st) } catch (eRt) { rtag = null }
      var rodDef = null
      try { rodDef = F.rodDefOfStack(st, rtag) } catch (eRd) { rodDef = rodBaseDef }
      addLines(list, F.rodTooltipLines(rodDef || rodBaseDef))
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
  var rodUi = {
    equip: '', baits: {}, rods: {}, balance: -1, msg: '', msgKind: '', loaded: false, busyUntil: 0,
    rodLv: 0, rodBase: '', rodName: '', nextLv: 0, nextBase: '', nextName: '', nextCost: 0, nextSucc: 0, nextStay: 0,
    partsOwned: {}, partsEquip: {}, stBox: 1, stCharge: 1, stDecay: 1, stBite: 1, stBig: 1, stLine: 0
  }   // 낚싯대 커스텀 탭 상태 (서브탭 6 + 종합 스탯)
  var rodSub = 'enh'   // 'enh' | 'bobber' | 'reel' | 'line' | 'hook' | 'bait'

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
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playByName === 'function') return ra.cli.playByName('NOTE_BLOCK_PLING', 1.5, 'fishing', 0.25) } catch (eRa) {}   // 🔊 18번: 낚시 배율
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
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi('UI_BUTTON_CLICK', pitch) } catch (eRa) {}   // 🔊 18번: UI 배율
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (eV) {}
      var inst = SSI.forUI(ev, Number(pitch) || 1.0)
      mc.getSoundManager().play(inst)
    } catch (e1) {}
  }

  // ── 릴 감는 소리 (2026-12-28 형락님 "미니게임 당기는소리 현실 릴 감는소리로" → "합성 말고 실제 녹음으로") ──
  //   · 실제 CC0 녹음 2종(2026-12-28 교체 — 합성음 폐기):
  //       reel_in.ogg   ← soundza.com/sound/fishing-reel-winding (CC0 · 2.9s WAV 녹음, 0.28~0.75s 0.47s 구간)
  //       reel_drag.ogg ← soundza.com/sound/fishing-reel (CC0 · 9.0s WAV 녹음, 3.86~4.25s 구간을 피치 -15%·저역 필터로 드랙 저항 느낌)
  //     → assets/kubejs/sounds/fishing/reel_in.ogg(0.47s · 11,916B · 피크 -3.6dB) · reel_drag.ogg(0.50s · 8,297B · 피크 -4.7dB) (sounds.json 등록)
  //   · 당기기(hold) 중에만 재생. 클립 길이(≈0.47~0.50s)에 맞춰 쿨다운 440ms — 다음 재생이 앞 클립 꼬리와 자연스럽게 겹쳐 연속 감기처럼 들린다(140ms 도배 금지).
  //   · 포획 범위 안(inBox): reel_in · vol 0.24 + progress*0.06 (0.24~0.30) · pitch 0.95 + progress*0.25 (0.95~1.20 — 실제 녹음이라 피치 변화는 완만하게)
  //   · 포획 범위 밖(!inBox): reel_drag · vol 0.22 + progress*0.05 (0.22~0.27) · pitch 0.85 + progress*0.15 (0.85~1.00)
  //   · 미니게임 종료·취소·창 닫힘에서 즉시 중지(hold=false 면 무음, 쿨다운 리셋으로 다음 누름에 바로 재생)
  var REEL_SOUND_CD_MS = 440
  var REEL_SND_IN = 'kubejs:fishing.reel_in'
  var REEL_SND_DRAG = 'kubejs:fishing.reel_drag'
  var reelSoundAt = 0
  var reelSoundCount = 0
  var reelSoundLog = []
  function playReelSound(progress, inBox, now) {
    var t = Number(now)
    if (!isFinite(t)) t = Date.now()
    if (t - reelSoundAt < REEL_SOUND_CD_MS) return false
    reelSoundAt = t
    var pr = Number(progress)
    if (!isFinite(pr) || pr < 0) pr = 0
    if (pr > 1) pr = 1
    var pitch = inBox ? (0.95 + pr * 0.25) : (0.85 + pr * 0.15)
    var baseVol = inBox ? (0.24 + pr * 0.06) : (0.22 + pr * 0.05)
    // 🔊 18번 사운드 믹서: 낚시 배율(0~100%)을 곱한다 — 0(음소거·0%)이면 재생하지 않고 기록만 남긴다
    var vol = baseVol
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.mult === 'function') vol = baseVol * ra.cli.mult('fishing') } catch (eRa) {}
    var sndId = inBox ? REEL_SND_IN : REEL_SND_DRAG
    var rec = { t: t, progress: pr, inBox: !!inBox, pitch: pitch, volume: vol, baseVolume: baseVol, sound: sndId, played: false }
    reelSoundCount++
    reelSoundLog.push(rec)
    if (reelSoundLog.length > 64) reelSoundLog.shift()
    if (!(vol > 0)) { rec.muted = true; return true }
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      var SEv = Java.loadClass('net.minecraft.sounds.SoundEvent')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SEv.createVariableRangeEvent(RL.parse(sndId))
      var inst = null
      try { inst = SSI.forUI(ev, pitch, vol) } catch (e1) { try { inst = SSI.forUI(ev, pitch) } catch (e2) {} }
      if (inst && mc && typeof mc.getSoundManager === 'function') mc.getSoundManager().play(inst)
      rec.played = !!inst
    } catch (e3) {}
    return true
  }
  function stopReelSound() { reelSoundAt = 0 }
  function resetReelSound() { reelSoundAt = 0; reelSoundCount = 0; reelSoundLog.length = 0 }
  function reelSoundState() { return { cooldownMs: REEL_SOUND_CD_MS, count: reelSoundCount, lastAt: reelSoundAt, log: reelSoundLog.slice() } }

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
  function parseSemiMap(text) {
    var out = {}
    var parts = String(text || '').split(';')
    for (var i = 0; i < parts.length; i++) { var s = String(parts[i] || ''); if (s) out[s] = 1 }
    return out
  }
  function parseKVMap(text) {
    var out = {}
    var parts = String(text || '').split(';')
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i]).split('|')
      if (p.length < 2) continue
      out[String(p[0])] = String(p[1])
    }
    return out
  }
  function onRodStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    rodUi.equip = String(dStr(d, 'equip', ''))
    rodUi.balance = Math.floor(dNum(d, 'balance', -1))
    rodUi.rods = parseShopMap(dStr(d, 'rods', ''))
    rodUi.baits = parseShopMap(dStr(d, 'baits', ''))
    rodUi.rodLv = Math.floor(dNum(d, 'rodLv', 0))
    rodUi.rodBase = String(dStr(d, 'rodBase', ''))
    rodUi.rodName = String(dStr(d, 'rodName', ''))
    rodUi.nextLv = Math.floor(dNum(d, 'nextLv', 0))
    rodUi.nextBase = String(dStr(d, 'nextBase', ''))
    rodUi.nextName = String(dStr(d, 'nextName', ''))
    rodUi.nextCost = Math.floor(dNum(d, 'nextCost', 0))
    rodUi.nextSucc = Math.floor(dNum(d, 'nextSucc', 0))
    rodUi.nextStay = Math.floor(dNum(d, 'nextStay', 0))
    rodUi.partsOwned = parseSemiMap(dStr(d, 'partsOwned', ''))
    rodUi.partsEquip = parseKVMap(dStr(d, 'partsEquip', ''))
    rodUi.stBox = dNum(d, 'stBox', 1)
    rodUi.stCharge = dNum(d, 'stCharge', 1)
    rodUi.stDecay = dNum(d, 'stDecay', 1)
    rodUi.stBite = dNum(d, 'stBite', 1)
    rodUi.stBig = dNum(d, 'stBig', 1)
    rodUi.stLine = Math.floor(dNum(d, 'stLine', 0))
    var msg = dStr(d, 'msg', '')
    var kind = dStr(d, 'msgKind', '')
    if (msg) { rodUi.msg = msg; rodUi.msgKind = kind }
    rodUi.loaded = true
    // 인월드 낚싯대 키트 렌더(찌·바늘 스프라이트 · 줄 색)에 내 장착 파츠 전달 (raks_mobs FishingRodTipPos)
    try {
      var JTip = Java.loadClass('com.raks.mobs.client.fish.FishingRodTipPos')
      if (JTip) JTip.setLocalParts(String(rodUi.partsEquip.bobber || ''), String(rodUi.partsEquip.hook || ''), String(rodUi.partsEquip.line || ''))
    } catch (eTip) {}
  }

  // ── 다른 플레이어 낚시 파츠 외형 동기화 (2026-12-29) ────────────────
  //   서버 fishing:player_parts { uuid, bobber, line, hook } (퇴장은 remove:1) →
  //   raks_mobs FishingRodTipPos.setPlayerParts(uuid, bobber, line, hook) → FishingHookKitRenderer 가 타 플레이어의 찌·줄·바늘·LED 를 그린다.
  var JTipCls = null
  var JTipTried = false
  function fishingTipClass() {
    if (JTipTried) return JTipCls
    JTipTried = true
    try { JTipCls = Java.loadClass('com.raks.mobs.client.fish.FishingRodTipPos') } catch (eJC) { JTipCls = null }
    return JTipCls
  }
  function selfUuid() {
    try { if (mc.player) return String(mc.player.getStringUUID()) } catch (eSU1) {}
    try { if (mc.player && mc.player.uuid) return String(mc.player.uuid) } catch (eSU2) {}
    return ''
  }
  function onPlayerPartsPacket(event) {
    var d = eventData(event)
    if (!d) return
    var uuid = dStr(d, 'uuid', '')
    if (!uuid) return
    var JTip = fishingTipClass()
    if (dNum(d, 'remove', 0) > 0) {
      if (JTip) { try { JTip.removePlayerParts(uuid) } catch (ePR) {} }
      return
    }
    var bobber = dStr(d, 'bobber', '')
    var line = dStr(d, 'line', '')
    var hook = dStr(d, 'hook', '')
    // 2027-01-01 (18번) — 장비 미니 배지용 내 파츠(찌·줄·바늘) 보관 — 외형 클래스 유무와 무관하게 기록
    if (uuid === selfUuid()) badgeSelfParts = { bobber: bobber, line: line, hook: hook }
    if (!JTip) return
    try { JTip.setPlayerParts(uuid, bobber, line, hook) } catch (ePS) {}
    // 내 파츠도 서버 권위 값으로 맞춘다 — 접속 직후 낚시 UI 를 열지 않아도 내 찌·줄·바늘이 장착 외형으로 보인다
    if (uuid === selfUuid()) {
      try { JTip.setLocalParts(bobber, hook, line) } catch (ePL) {}
    }
  }
  function clearSyncedPlayerParts() {
    badgeSelfParts = null
    try {
      var JTip = fishingTipClass()
      if (JTip) {
        JTip.clearPlayerParts()
        JTip.setLocalParts('bobber_basic', 'hook_iron', 'line_nylon')
      }
    } catch (eCP) {}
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
  function doRodEnhance() {
    var now = Date.now()
    if (now < rodUi.busyUntil) return false
    if (!(rodUi.rodLv >= 1) || rodUi.rodLv >= 10) return false
    rodUi.busyUntil = now + 320
    playUiClick(1.3)
    try { mc.player.sendData(CH_ROD_ENHANCE, {}); return true } catch (e1) { return false }
  }
  function doPartBuy(base) {
    var now = Date.now()
    if (now < rodUi.busyUntil) return false
    rodUi.busyUntil = now + 320
    playUiClick(1.2)
    try { mc.player.sendData(CH_PART_BUY, { id: String(base || '') }); return true } catch (e1) { return false }
  }
  function doPartEquip(base) {
    var now = Date.now()
    if (now < rodUi.busyUntil) return false
    rodUi.busyUntil = now + 320
    playUiClick(1.15)
    try { mc.player.sendData(CH_PART_EQUIP, { id: String(base || '') }); return true } catch (e1) { return false }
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
    var headId = mode === 'shop' ? 'kubejs:bait_worm' : (mode === 'codex' ? 'kubejs:fish_dragon_carp' : (mode === 'rod' ? 'kubejs:rod_celestial' : 'kubejs:fish_crucian'))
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

  // ── 탭 4: 낚시 도감 (53종 · 등급 필터 칩 · 등급/서식 배지 · 2열 스크롤) ───────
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

  // ── 탭 3: 낚싯대 커스텀 — 서브탭 6개 [강화][찌][릴][낚싯줄][바늘][미끼] + 우측 종합 스탯 카드 (2026-12-28 v2 시안) ──
  var PART_TEX_BASE = 'kubejs:textures/gui/fishing_parts/'
  var partRLs = {}
  // 2026-12-28 — 낚싯대 10종 1:1 매핑(기존 5종 Lv.1~5 + 신규 5종 Lv.6~10): 트랙 10칸 색·이름
  var PART_TIER_COL = {
    wood: [134, 100, 58], bamboo: [92, 134, 66], bronze: [168, 118, 58], deepsea: [66, 100, 164], dragon: [190, 142, 26],
    astral: [126, 84, 190], crimson: [176, 40, 52], glacial: [140, 196, 228], eclipse: [92, 52, 132], celestial: [206, 186, 118]
  }
  var ROD_TIER_OF_BASE = {
    rod_wood: 'wood', rod_bamboo: 'bamboo', rod_bronze: 'bronze', rod_deepsea: 'deepsea', rod_dragon: 'dragon',
    rod_astral: 'astral', rod_crimson: 'crimson', rod_glacial: 'glacial', rod_eclipse: 'eclipse', rod_celestial: 'celestial'
  }
  var ROD_TIER_NAME = {
    wood: '나무', bamboo: '대나무', bronze: '청동', deepsea: '심해', dragon: '용왕',
    astral: '성운', crimson: '진홍', glacial: '만년설', eclipse: '일식', celestial: '천상'
  }
  function argb(r, gg, b, a) {
    var aa = (a === undefined) ? 255 : a
    return ((aa << 24) | (r << 16) | (gg << 8) | b) | 0
  }
  function blendCol(c1, c2, t) {
    var r = Math.round(c1[0] * (1 - t) + c2[0] * t)
    var gg = Math.round(c1[1] * (1 - t) + c2[1] * t)
    var b = Math.round(c1[2] * (1 - t) + c2[2] * t)
    return [r, gg, b]
  }
  function fmtMul(v) {
    var n = Number(v)
    if (!isFinite(n)) n = 1
    if (n < 1) return '×' + n.toFixed(3)
    return '×' + n.toFixed(2)
  }
  function drawPartIcon(g, base, x, y, size) {
    var rl = partRLs[base]
    if (rl === undefined) {
      try { rl = McRL ? McRL.parse(PART_TEX_BASE + String(base) + '.png') : null } catch (e0) { rl = null }
      partRLs[base] = rl
    }
    if (!rl) return false
    var px = 32
    try {
      var prev = blendBegin(1)
      try { g.blit(rl, Math.round(x), Math.round(y), Math.round(size), Math.round(size), 0, 0, px, px, px, px); blendEnd(prev); return true } catch (e1) { blendEnd(prev) }
    } catch (e2) {}
    return false
  }
  function fillCircle(g, cx, cy, r, col) {
    var rr = Math.ceil(r)
    for (var dy = -rr; dy <= rr; dy++) {
      var half = Math.sqrt(Math.max(0, r * r - dy * dy))
      var hw = Math.round(half * 2) / 2
      if (hw <= 0) continue
      fillRect(g, Math.round(cx - hw), Math.round(cy + dy), Math.round(hw * 2), 1, col)
    }
  }
  function drawCircleNode(g, cx, cy, r, fill, outline, text, tcol) {
    fillCircle(g, cx, cy, r + 1, outline)
    fillCircle(g, cx, cy, r, fill)
    if (text !== undefined && text !== null && text !== '') drawCentered(g, font0, String(text), cx, cy - 4, tcol, false)
  }
  //   fillCircle/drawCircleNode 가 쓰는 폰트 홀더 (매 프레임 drawRodBody 진입 시 세팅)
  var font0 = null
  function drawRodSubTabs(g, font, vx, vy, inRect, pushClick) {
    var subs = [
      { id: 'enh', label: '강화', w: 48 }, { id: 'bobber', label: '찌', w: 56 }, { id: 'reel', label: '릴', w: 56 },
      { id: 'line', label: '낚싯줄', w: 68 }, { id: 'hook', label: '바늘', w: 56 }, { id: 'bait', label: '미끼', w: 48 }
    ]
    var sx = 12
    for (var i = 0; i < subs.length; i++) {
      var sb = subs[i]
      var act = rodSub === sb.id
      var hov = inRect(vx, vy, sx, 38.5, sb.w, 16.5)
      fillRect(g, sx, 38.5, sb.w, 16.5, act ? PC.sage : (hov ? PC.cardHi : PC.card))
      boxBorderP(g, sx, 38.5, sb.w, 16.5, act ? PC.sageDk : PC.line)
      if (act) fillRect(g, sx + 1, 39, sb.w - 2, 1, PC.sageHi)
      drawCentered(g, font, sb.label, sx + sb.w / 2, 43, act ? PC.offwhite : PC.inkSoft, false)
      pushClick(sx, 38.5, sb.w, 16.5, 'subtab:' + sb.id)
      sx += sb.w + 3
    }
  }
  // ── 우측 종합 스탯 카드 (모든 서브탭 공통) ─────────────────────────
  function drawRodStatsCard(g, font, x, y, w, h) {
    fillRect(g, x, y, w, h, PC.paperDk)
    boxBorderP(g, x, y, w, h, PC.line)
    fillRect(g, x + 1, y + 1, w - 2, 1, PC.paperHi)
    fillRect(g, x, y, 3, h, PC.sage)
    drawStr(g, font, '종합 스탯', x + 10, y + 3, PC.ink, false)
    drawScaledRight(g, font, '장착 5종 합산 · 미끼 제외', x + w - 8, y + 4, 0.8, PC.inkFaint, 106)
    var eq = rodUi.partsEquip || {}
    var curRodName = rodUi.rodLv >= 1 ? ('Lv.' + rodUi.rodLv + ' ' + rodUi.rodName) : '낚싯대 없음'
    var rows = [
      { base: rodUi.rodBase || 'rod_wood', name: curRodName, role: '낚싯대', isRod: true },
      { base: eq.bobber || 'bobber_basic', name: (F.partOf(eq.bobber || 'bobber_basic') || {}).name || '기본 빨간 찌', role: '찌' },
      { base: eq.reel || 'reel_wood', name: (F.partOf(eq.reel || 'reel_wood') || {}).name || '나무 감개 릴', role: '릴' },
      { base: eq.line || 'line_nylon', name: (F.partOf(eq.line || 'line_nylon') || {}).name || '기본 나일론줄', role: '낚싯줄' },
      { base: eq.hook || 'hook_iron', name: (F.partOf(eq.hook || 'hook_iron') || {}).name || '기본 철 바늘', role: '바늘' }
    ]
    var yy = y + 15
    for (var i = 0; i < rows.length; i++) {
      var rr = rows[i]
      if (rr.isRod) drawFishIcon(g, 'kubejs:' + rr.base, x + 7, yy, 14)
      else drawPartIcon(g, rr.base, x + 7, yy, 14)
      drawScaledLeft(g, font, rr.name, x + 25, yy + 3, 0.94, PC.ink, 112)
      drawScaledRight(g, font, rr.role, x + w - 8, yy + 3, 0.82, PC.inkFaint, 30)
      yy += 14
    }
    fillRect(g, x + 8, yy + 1, w - 16, 1, PC.lineSoft)
    yy += 5
    var stats = [
      ['포획 범위 지수', fmtMul(rodUi.stBox), PC.ink],
      ['충전 배율', fmtMul(rodUi.stCharge), PC.ink],
      ['감쇠 배율', fmtMul(rodUi.stDecay), PC.ink],
      ['입질 대기', fmtMul(rodUi.stBite), PC.ink],
      ['대어·월척', fmtMul(rodUi.stBig), rodUi.stBig < 1 ? PC.sageDeep : PC.ink],
      ['줄 끊김 방지', rodUi.stLine > 0 ? '1회' : '없음', rodUi.stLine > 0 ? PC.water : PC.inkFaint]
    ]
    for (var si = 0; si < stats.length; si++) {
      drawScaledLeft(g, font, stats[si][0], x + 10, yy + 2, 0.94, PC.inkSoft, 80)
      drawScaledRight(g, font, stats[si][1], x + w - 10, yy + 1, 1.05, stats[si][2], 80)
      yy += 14
    }
    drawScaledLeft(g, font, '※ 미끼 효과는 사용 시 별도 적용', x + 10, y + h - 12, 0.8, PC.inkFaint, w - 18)
  }

  // ── [강화] 패널 — Lv.1~10 트랙 · 미리보기 · 성능 비교 · 성공 확률 · 비용 · 강화하기 ──
  function drawEnhPanel(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < rodUi.busyUntil
    var curLv = rodUi.rodLv
    var hasRod = curLv >= 1
    var curDef = hasRod ? F.rodByLevel(curLv) : null
    var nextDef = (hasRod && curLv < 10) ? F.rodByLevel(curLv + 1) : null
    var isMax = curLv >= 10

    // ① Lv.1~10 트랙 (12,58,326,38)
    fillRect(g, 12, 58, 326, 38, PC.paperDk)
    boxBorderP(g, 12, 58, 326, 38, PC.line)
    fillRect(g, 13, 59, 324, 1, PC.paperHi)
    var xs = [34, 65.3, 96.6, 127.9, 159.2, 190.5, 221.8, 253.1, 284.4, 315.7]
    var cy = 72.5
    var tiers = ['wood', 'bamboo', 'bronze', 'deepsea', 'dragon', 'astral', 'crimson', 'glacial', 'eclipse', 'celestial']
    var basePaper = [182, 170, 146]
    // 10종 1:1 — 노드 1개마다 제 등급 색 띠 1칸 (나무→대나무→청동→심해→용왕→성운→진홍→만년설→일식→천상)
    for (var t = 0; t < 10; t++) {
      var tc = PART_TIER_COL[tiers[t]]
      var bx0 = xs[t] - 13.5
      var bx1 = xs[t] + 13.5
      var bc = blendCol(basePaper, tc, 0.30)
      fillRoundCard(g, bx0, 61.5, bx1 - bx0, 19.5, argb(bc[0], bc[1], bc[2]), 4)
      var tcol = blendCol([46, 42, 34], tc, 0.75)
      drawScaledCentered(g, font, ROD_TIER_NAME[tiers[t]], xs[t], 86, argb(tcol[0], tcol[1], tcol[2]), 0.72, 27, false)
    }
    // 연결선 — 현재 레벨까지 초록, 이후는 회색
    var doneTo = hasRod ? (curLv - 1) : -1
    if (doneTo >= 1) fillRect(g, xs[0], cy - 1, xs[doneTo] - xs[0] + 2, 2, PC.sageDeep)
    var remFrom = doneTo < 0 ? 0 : doneTo
    if (remFrom < 9) fillRect(g, xs[remFrom], cy - 1, xs[9] - xs[remFrom], 2, PC.lineSoft)
    // 노드 10개
    for (var i = 0; i < 10; i++) {
      var lv = i + 1
      var nx = xs[i]
      if (hasRod && lv < curLv) {
        fillCircle(g, nx, cy, 7.4, PC.sageDk); fillCircle(g, nx, cy, 6.4, PC.sageDeep)
        drawCentered(g, font, String(lv), nx, cy - 4, PC.cream, false)
      } else if (hasRod && lv === curLv) {
        fillCircle(g, nx, cy, 9.2, argb(242, 210, 120, 150)); fillCircle(g, nx, cy, 7.8, argb(242, 201, 76)); fillCircle(g, nx, cy, 6.8, argb(255, 229, 138))
        drawCentered(g, font, String(lv), nx, cy - 4, PC.ink, false)
      } else if (hasRod && lv === curLv + 1) {
        fillCircle(g, nx, cy, 7.8, PC.gold); fillCircle(g, nx, cy, 6.8, PC.cream)
        drawCentered(g, font, String(lv), nx, cy - 4, PC.gold, false)
      } else {
        fillCircle(g, nx, cy, 7.0, PC.lineSoft); fillCircle(g, nx, cy, 6.0, PC.paper)
        drawCentered(g, font, String(lv), nx, cy - 4, PC.inkFaint, false)
      }
    }

    // ② 미리보기 (다크 글라스) 12,100,150,64
    fillRect(g, 12, 100, 150, 64, argb(18, 28, 46))
    fillRect(g, 13, 101, 148, 1, argb(30, 44, 66))
    boxBorderP(g, 12, 100, 150, 64, argb(58, 108, 122))
    drawScaledLeft(g, font, '현재', 19, 103, 0.86, argb(150, 172, 194), 40)
    drawScaledRight(g, font, '다음', 155, 103, 0.86, argb(255, 229, 138), 40)
    if (hasRod) drawFishIcon(g, 'kubejs:' + curDef.base, 18, 113, 28)
    drawScaledCentered(g, font, '→', 77, 121, argb(255, 229, 138), 1.5, 20, false)
    if (nextDef) drawFishIcon(g, 'kubejs:' + nextDef.base, 105, 112, 32)
    else if (hasRod) drawFishIcon(g, 'kubejs:' + curDef.base, 105, 112, 32)
    // 10종 1:1 매핑 — 이름이 길어지면(예: 'Lv.7 진홍 용린 낚싯대 → Lv.8 만년설의 낚싯대') 두 줄로 나눠 잘림 없이 보여 준다
    if (!hasRod) {
      drawScaledLeft(g, font, '보유 낚싯대 없음', 19, 151, 0.86, argb(255, 249, 236), 138)
    } else if (isMax) {
      drawScaledLeft(g, font, 'Lv.10 ★각성 — 최고 단계', 19, 151, 0.86, argb(255, 249, 236), 138)
    } else {
      var pL1 = 'Lv.' + curLv + ' ' + curDef.name
      var pL2 = '→ Lv.' + nextDef.level + ' ' + nextDef.name
      var pW1 = tw(font, pL1), pW2 = tw(font, pL2)
      if ((pW1 + 14 + pW2) * 0.86 <= 138) {
        drawScaledLeft(g, font, pL1 + ' → ' + pL2.substring(2), 19, 151, 0.86, argb(255, 249, 236), 138)
      } else {
        drawScaledLeft(g, font, pL1, 19, 146, 0.8, argb(226, 236, 250), 138)
        drawScaledLeft(g, font, pL2, 19, 155, 0.8, argb(255, 229, 138), 138)
      }
    }

    // ③ 성능 비교 166,100,172,64
    fillRect(g, 166, 100, 172, 64, PC.card)
    boxBorderP(g, 166, 100, 172, 64, PC.lineSoft)
    drawStr(g, font, '성능 비교', 174, 103, PC.ink, false)
    var statRows = [
      ['포획 범위 지수', 'boxMult'], ['충전 배율', 'chargeMult'], ['감쇠 배율', 'decayMult'], ['입질 대기', 'biteMult']
    ]
    var ry = 117
    for (var s = 0; s < statRows.length; s++) {
      var key = statRows[s][1]
      drawScaledLeft(g, font, statRows[s][0], 174, ry + 1, 0.92, PC.inkSoft, 60)
      if (hasRod) {
        drawScaledRight(g, font, fmtMul(curDef[key]), 252, ry + 1, 0.92, PC.inkSoft, 44)
        drawScaledCentered(g, font, '→', 264, ry + 1, 0.9, PC.inkFaint, 14, false)
        if (nextDef) drawScaledRight(g, font, fmtMul(nextDef[key]), 330, ry, 0.98, PC.sageDeep, 48)
      } else {
        drawScaledRight(g, font, '—', 330, ry + 1, 0.92, PC.inkFaint, 40)
      }
      ry += 11.5
    }

    // ④ 강화 성공 확률 게이지 12,168,326,46
    fillRect(g, 12, 168, 326, 46, PC.paperDk)
    boxBorderP(g, 12, 168, 326, 46, PC.line)
    fillRect(g, 13, 169, 324, 1, PC.paperHi)
    drawStr(g, font, '강화 성공 확률', 21, 171, PC.ink, false)
    if (hasRod && nextDef) {
      var succ = rodUi.nextSucc
      var stay = rodUi.nextStay
      drawScaledRight(g, font, '성공 ' + succ + '%', 329, 170, 1.25, PC.sageDeep, 90)
      var bx = 21, by = 184.5, bw = 308, bh = 10.5
      fillRoundCard(g, bx, by, bw, bh, argb(86, 94, 108), 2)
      var sw = Math.round(bw * succ / 100)
      if (sw > 1) {
        fillRoundCard(g, bx, by, sw - 1, bh, argb(53, 201, 122), 2)
        drawCentered(g, font, String(succ) + '%', bx + sw / 2, by + 1, argb(24, 30, 26), false)
      }
      if (bw - sw > 1) {
        fillRoundCard(g, bx + sw, by, bw - sw, bh, argb(128, 140, 158), 2)
        if (stay >= 9) drawCentered(g, font, String(stay) + '%', bx + sw + (bw - sw) / 2, by + 1, PC.cream, false)
      }
      fillRect(g, bx, 203, 5, 5, argb(53, 201, 122))
      drawScaledLeft(g, font, '성공 ' + succ + '%', bx + 8, 202, 0.9, PC.sageDeep, 80)
      fillRect(g, bx + 62, 203, 5, 5, argb(128, 140, 158))
      drawScaledLeft(g, font, '실패 → 유지 ' + stay + '%', bx + 70, 202, 0.9, PC.inkSoft, 100)
      drawScaledRight(g, font, '실패해도 레벨 유지 · 하락 0% · 파괴 0%', 329, 202, 0.84, PC.inkFaint, 170)
    } else if (isMax) {
      drawScaledRight(g, font, '최고 단계', 329, 170, 1.2, PC.gold, 80)
      drawScaledLeft(g, font, 'Lv.10 ★각성 — 더 이상 강화할 수 없어요.', 21, 190, 0.95, PC.inkSoft, 300)
    } else {
      drawScaledLeft(g, font, '낚싯대가 없습니다 — 낚시 상점에서 Lv.1 나무 낚싯대(5,000원)를 먼저 구매하세요.', 21, 186, 0.95, PC.inkSoft, 308)
    }

    // ⑤ 소모 비용(원만) · 실패 안내 — 12,216
    if (hasRod && nextDef) {
      var cost = rodUi.nextCost
      var canPay = rodUi.balance < 0 || rodUi.balance >= cost
      drawScaledLeft(g, font, '소모', 14, 217, 0.86, PC.inkFaint, 30)
      drawScaledLeft(g, font, F.comma(cost) + '원', 36, 215, 1.25, canPay ? PC.inkGold : PC.red, 110)
      var balTxt = rodUi.balance >= 0 ? ('(보유 ' + F.comma(rodUi.balance) + '원)') : ''
      if (balTxt) drawScaledLeft(g, font, balTxt, 118, 217, 0.84, canPay ? PC.inkSoft : PC.red, 110)
      drawScaledLeft(g, font, '① 원(돈)만 — 강화석·촉매 없음 ② 결과는 성공/유지뿐', 14, 232, 0.84, PC.inkSoft, 226)
      drawScaledLeft(g, font, '실패하면 Lv.' + curLv + ' 그대로 유지됩니다', 14, 243, 0.84, PC.inkFaint, 226)
    } else {
      drawScaledLeft(g, font, '강화는 Lv.1~10 · 원(돈)만 · 성공/유지 · 하락·파괴 없음', 14, 226, 0.86, PC.inkFaint, 326)
    }

    // ⑥ 강화하기 버튼 243,216,95,36
    var bx0 = 243, by0 = 216, bw0 = 95, bh0 = 36
    var canEnh = hasRod && !!nextDef && !busy && (rodUi.balance < 0 || rodUi.balance >= rodUi.nextCost)
    var btnHov = inRect(vx, vy, bx0, by0, bw0, bh0)
    fillRect(g, bx0 + 1, by0 + 1, bw0, bh0, PC.shadow)
    fillRect(g, bx0, by0, bw0, bh0, canEnh ? (btnHov ? PC.sageHi : PC.sage) : PC.paperDk)
    boxBorderP(g, bx0, by0, bw0, bh0, canEnh ? PC.sageDk : PC.line)
    if (canEnh) fillRect(g, bx0 + 1, by0 + 1, bw0 - 2, 1, PC.sageHi)
    var btnLabel = !hasRod ? '낚싯대 없음' : (isMax ? '최고 단계' : (canEnh ? '강화하기' : '원 부족'))
    drawScaledCentered(g, font, btnLabel, bx0 + bw0 / 2, by0 + 7, canEnh ? PC.cream : PC.inkFaint, 1.3, bw0 - 8, false)
    if (nextDef) drawScaledCentered(g, font, '→ Lv.' + nextDef.level + ' ' + nextDef.name, bx0 + bw0 / 2, by0 + 25, canEnh ? PC.sageLight : PC.inkFaint, 0.8, bw0 - 8, false)
    else if (hasRod) drawScaledCentered(g, font, 'Lv.10 ★각성', bx0 + bw0 / 2, by0 + 25, PC.inkFaint, 0.8, bw0 - 8, false)
    pushClick(bx0, by0, bw0, bh0, 'enhance')
  }

  // ── [찌][릴][낚싯줄][바늘] 파츠 패널 ────────────────────────────────
  function drawPartsPanel(g, font, kind, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < rodUi.busyUntil
    var list = F.PARTS[kind] || []
    var eqBase = rodUi.partsEquip[kind] || F.DEFAULT_PART_EQUIP[kind]
    var ownedCount = 0
    for (var c = 0; c < list.length; c++) {
      if (Number(list[c].price) <= 0 || rodUi.partsOwned[list[c].base]) ownedCount++
    }
    drawScaledLeft(g, font, F.PART_TITLE[kind] || (F.KIND_LABEL[kind] + ' 커스텀'), 16, 60, 1.05, PC.ink, 110)
    drawScaledLeft(g, font, '보유 ' + ownedCount + '/5 · 장착 1', 96, 61, 0.92, PC.inkSoft, 100)
    drawScaledRight(g, font, '구매는 낚시 상점 재화(원)로', 338, 61, 0.82, PC.inkFaint, 130)
    for (var i = 0; i < list.length; i++) {
      var it = list[i]
      var owned = Number(it.price) <= 0 || !!rodUi.partsOwned[it.base]
      var equipped = eqBase === it.base
      var rx = 12, ry = 70 + i * 36, rw = 326, rh = 33
      var rhov = inRect(vx, vy, rx, ry, rw, rh)
      fillRect(g, rx, ry, rw, rh, equipped ? PC.cardHi : (rhov ? PC.cardHi : PC.card))
      boxBorderP(g, rx, ry, rw, rh, equipped ? PC.sage : PC.lineSoft)
      if (equipped) fillRect(g, rx, ry, 3, rh, PC.sage)
      drawPartIcon(g, it.base, rx + 8, ry + 4.5, 24)
      drawScaledLeft(g, font, it.name, rx + 38, ry + 4, 1.04, PC.ink, 200)
      drawScaledLeft(g, font, it.summary, rx + 38, ry + 17, 0.86, PC.inkSoft, 210)
      var btx = rx + 256, btw = 62
      if (equipped) {
        fillRoundCard(g, btx, ry + 8, btw, 18, PC.sage, 2)
        boxBorderP(g, btx, ry + 8, btw, 18, PC.sageDk)
        drawCentered(g, font, '장착 중', btx + btw / 2, ry + 13, PC.offwhite, false)
        pushClick(btx, ry + 8, btw, 18, 'part_same')
      } else if (owned) {
        drawScaledRight(g, font, '보유', rx + rw - 8, ry + 2, 0.8, PC.sageDeep, 40)
        var hov1 = inRect(vx, vy, btx + 2, ry + 13, btw - 4, 16)
        fillRoundCard(g, btx + 2, ry + 13, btw - 4, 16, busy ? PC.paperDk : (hov1 ? PC.sageHi : PC.sage), 2)
        boxBorderP(g, btx + 2, ry + 13, btw - 4, 16, PC.sageDk)
        drawCentered(g, font, '장착', btx + btw / 2, ry + 17, busy ? PC.inkFaint : PC.offwhite, false)
        pushClick(btx + 2, ry + 13, btw - 4, 16, 'part_equip:' + it.base)
        pushClick(rx, ry, rw, rh, 'part_equip:' + it.base)
      } else {
        var priceTxt = F.comma(it.price) + '원'
        drawScaledRight(g, font, priceTxt, rx + rw - 8, ry + 2, 0.86, (rodUi.balance >= 0 && rodUi.balance < it.price) ? PC.red : PC.inkGold, 80)
        var hov2 = inRect(vx, vy, btx + 2, ry + 13, btw - 4, 16)
        fillRoundCard(g, btx + 2, ry + 13, btw - 4, 16, busy ? PC.paperDk : (hov2 ? PC.cardHi : PC.cardHi), 2)
        boxBorderP(g, btx + 2, ry + 13, btw - 4, 16, hov2 ? PC.sage : PC.line)
        drawCentered(g, font, '구매', btx + btw / 2, ry + 17, busy ? PC.inkFaint : PC.inkSoft, false)
        pushClick(btx + 2, ry + 13, btw - 4, 16, 'part_buy:' + it.base)
      }
    }
  }

  // ── [미끼] 패널 — 5종 장착/교체 (기존 미끼 장착 기능을 이 서브탭으로 이동) ──
  function drawBaitPanel(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < rodUi.busyUntil
    var eqBase = rodUi.equip || ''
    var eqBait = eqBase ? F.baitByBase(eqBase) : null
    var ownKinds = 0
    for (var c = 0; c < F.BAITS.length; c++) if ((rodUi.baits[F.BAITS[c].base] || 0) > 0) ownKinds++
    drawScaledLeft(g, font, '미끼 커스텀', 16, 60, 1.05, PC.ink, 90)
    drawScaledLeft(g, font, '보유 ' + ownKinds + '/5 · ' + (eqBait ? ('장착 ' + eqBait.name) : '장착 없음'), 78, 61, 0.9, PC.inkSoft, 190)
    if (eqBait) {
      var ux = 268, uw = 70, uy = 58, uh = 15
      var uhov = inRect(vx, vy, ux, uy, uw, uh)
      fillRoundCard(g, ux, uy, uw, uh, uhov ? PC.cardHi : PC.paperDk, 2)
      boxBorderP(g, ux, uy, uw, uh, uhov ? PC.red : PC.line)
      drawCentered(g, font, '장착 해제', ux + uw / 2, uy + 3, uhov ? PC.red : PC.inkSoft, false)
      pushClick(ux, uy, uw, uh, 'rod_unequip')
    }
    for (var i = 0; i < F.BAITS.length; i++) {
      var b = F.BAITS[i]
      var ry = 72 + i * 36, rx = 12, rw = 326, rh = 32
      var isEq = eqBase === b.base
      var own = rodUi.baits[b.base] || 0
      var rhov = inRect(vx, vy, rx, ry, rw, rh)
      fillRect(g, rx, ry, rw, rh, isEq ? PC.cardHi : (rhov ? PC.cardHi : PC.card))
      boxBorderP(g, rx, ry, rw, rh, isEq ? PC.sage : PC.lineSoft)
      if (isEq) fillRect(g, rx, ry, 3, rh, PC.sage)
      drawFishIcon(g, b.id, rx + 8, ry + 4, 24)
      drawScaledLeft(g, font, b.name, rx + 38, ry + 2, 1.0, PC.ink, 200)
      drawScaledRight(g, font, '보유 ' + own + '개', rx + rw - 8, ry + 2, 0.82, own > 0 ? PC.sageDeep : PC.inkFaint, 70)
      var bl = (b.shopLines && b.shopLines.length >= 2) ? b.shopLines : [String(b.summary || ''), '']
      var btx0 = rx + 256
      drawScaledLeft(g, font, bl[0], rx + 38, ry + 12, 0.76, PC.inkSoft, btx0 - 6 - (rx + 38))
      if (bl[1]) drawScaledLeft(g, font, bl[1], rx + 38, ry + 21, 0.76, PC.inkSoft, btx0 - 6 - (rx + 38))
      var btx = rx + 256, btw = 62
      if (isEq) {
        fillRoundCard(g, btx, ry + 9, btw, 16, PC.sage, 2)
        boxBorderP(g, btx, ry + 9, btw, 16, PC.sageDk)
        drawCentered(g, font, '장착 중', btx + btw / 2, ry + 13, PC.offwhite, false)
        pushClick(btx, ry + 9, btw, 16, 'equip_same')
      } else if (own > 0) {
        var hov1 = inRect(vx, vy, btx, ry + 9, btw, 16)
        fillRoundCard(g, btx, ry + 9, btw, 16, busy ? PC.paperDk : (hov1 ? PC.sageHi : PC.sage), 2)
        boxBorderP(g, btx, ry + 9, btw, 16, PC.sageDk)
        drawCentered(g, font, eqBase ? '교체' : '장착', btx + btw / 2, ry + 13, busy ? PC.inkFaint : PC.offwhite, false)
        pushClick(btx, ry + 9, btw, 16, 'equip:' + b.base)
      } else {
        fillRoundCard(g, btx, ry + 9, btw, 16, PC.paperDk, 2)
        boxBorderP(g, btx, ry + 9, btw, 16, PC.line)
        drawCentered(g, font, '미보유', btx + btw / 2, ry + 13, PC.inkFaint, false)
        pushClick(btx, ry + 9, btw, 16, 'equip_none:' + b.base)
      }
    }
  }

  function drawRodBody(g, font, vx, vy, inRect, pushClick) {
    font0 = font
    drawRodSubTabs(g, font, vx, vy, inRect, pushClick)
    if (rodSub === 'bobber' || rodSub === 'reel' || rodSub === 'line' || rodSub === 'hook') drawPartsPanel(g, font, rodSub, vx, vy, inRect, pushClick)
    else if (rodSub === 'bait') drawBaitPanel(g, font, vx, vy, inRect, pushClick)
    else drawEnhPanel(g, font, vx, vy, inRect, pushClick)
    drawRodStatsCard(g, font, 342, 58, 182, 194)

    // 아래 — 안내/메시지 · 잔액 · 버튼
    if (rodUi.msg) {
      var mcol = rodUi.msgKind === 'err' ? PC.red : (rodUi.msgKind === 'stay' ? PC.inkGold : PC.sageDeep)
      drawScaledLeft(g, font, rodUi.msg, 16, 257, 0.95, mcol, WIN_W - 32)
    } else {
      var hint = '강화는 원(돈)만 · 결과는 성공/유지뿐 (실패해도 레벨 그대로, 하락·파괴 0%) — 강화할 낚싯대는 손에 든 것 → 보조손 → 보유 중 가장 높은 레벨 순'
      if (rodSub === 'bobber' || rodSub === 'reel' || rodSub === 'line' || rodSub === 'hook') hint = '한 번 구매하면 영구 보유 — [장착] 즉시 ' + F.KIND_LABEL[rodSub] + ' 효과가 바뀝니다 · 기본 파츠는 무료 지급'
      else if (rodSub === 'bait') hint = '장착한 미끼(또는 보조손에 든 미끼)만 사용되며 미니게임 시작 순간 1개 소모됩니다.'
      drawScaledLeft(g, font, hint, 16, 257, 0.82, PC.inkFaint, WIN_W - 32)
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

  // ── 탭 2: 미끼·낚싯대 상점 (미끼 5행 레이아웃 수정 · 낚싯대는 Lv.1 1줄 + 강화 탭 안내) ──
  function drawShopBody(g, font, vx, vy, inRect, pushClick) {
    var now = Date.now()
    var busy = now < shop.busyUntil
    // 왼쪽 — 미끼 5종 (5행 × 39px = 58..253)
    fillRect(g, 12, 38, 240, 216, PC.paperDk)
    boxBorderP(g, 12, 38, 240, 216, PC.line)
    fillRect(g, 13, 39, 238, 1, PC.paperHi)
    drawScaledLeft(g, font, '미끼 (미니게임 시작 시 1개 소모)', 20, 45, 0.92, PC.ink, 224)
    for (var i = 0; i < F.BAITS.length; i++) {
      var b = F.BAITS[i]
      var ry = 58 + i * 39
      var rx = 18
      var rw = 228
      var rh = 36
      fillRect(g, rx, ry, rw, rh, PC.card)
      boxBorderP(g, rx, ry, rw, rh, PC.lineSoft)
      drawFishIcon(g, b.id, rx + 4, ry + 3, 20)
      drawScaledLeft(g, font, b.name, rx + 28, ry + 2, 0.95, PC.ink, 118)
      var own = shop.baits[b.base] || 0
      drawScaledRight(g, font, '보유 ' + own, rx + rw - 6, ry + 2, 0.84, own > 0 ? PC.sageDeep : PC.inkFaint, 70)
      // 2026-12-28 — 미끼 행 2줄 요약 + 버튼 우측 정렬.
      //   [1개]/[10개] 버튼은 행 오른쪽 아래(ry+19..34, rx+134..). 1줄은 버튼 위쪽이라 행 전체 폭, 2줄은 버튼 왼쪽(b1x − 4)까지만.
      //   drawScaledLeft 에 maxW 를 넘기므로 어떤 해상도·폰트 배율에서도 텍스트 끝 x ≤ 버튼 시작 x − 4 가 보장된다.
      var b1x = rx + rw - 6 - 42 - 46
      var b10x = b1x + 46
      var lines = (b.shopLines && b.shopLines.length >= 2) ? b.shopLines : [String(b.summary || ''), '']
      drawScaledLeft(g, font, lines[0], rx + 28, ry + 10, 0.8, PC.inkSoft, rw - 28 - 8)
      if (lines[1]) drawScaledLeft(g, font, lines[1], rx + 28, ry + 18.5, 0.8, PC.inkSoft, b1x - 4 - (rx + 28))
      drawScaledLeft(g, font, F.comma(b.price) + '원', rx + 5, ry + 26, 0.82, PC.inkGold, b1x - 8 - (rx + 5))
      var b1h = inRect(vx, vy, b1x, ry + 19, 42, 15)
      drawSellButton(g, font, b1x, ry + 19, 42, 15, '1개', b1h, busy)
      pushClick(b1x, ry + 19, 42, 15, 'buy:' + b.base + ':1')
      var b10h = inRect(vx, vy, b10x, ry + 19, 42, 15)
      drawSellButton(g, font, b10x, ry + 19, 42, 15, '10개', b10h, busy)
      pushClick(b10x, ry + 19, 42, 15, 'buy:' + b.base + ':10')
    }

    // 오른쪽 — 낚싯대 Lv.1 구매 1줄 + 강화 탭 안내 (10종 1:1 매핑 안내로 갱신)
    fillRect(g, 258, 38, 266, 216, PC.paperDk)
    boxBorderP(g, 258, 38, 266, 216, PC.line)
    fillRect(g, 259, 39, 264, 1, PC.paperHi)
    drawScaledLeft(g, font, '낚싯대 (Lv.1~10 · 강화는 커스텀 탭에서)', 266, 45, 0.95, PC.ink, 252)
    var r0 = F.rodByLevel(1)
    var own1 = shop.rods[1] || 0
    var x2 = 264, y2 = 58, w2 = 254, h2 = 44
    fillRect(g, x2, y2, w2, h2, PC.card)
    boxBorderP(g, x2, y2, w2, h2, PC.lineSoft)
    drawFishIcon(g, r0.id, x2 + 4, y2 + 9, 24)
    drawScaledLeft(g, font, 'Lv.1 ' + r0.name, x2 + 32, y2 + 4, 1.0, PC.ink, 130)
    drawScaledLeft(g, font, F.comma(r0.price) + '원', x2 + 32, y2 + 14, 0.95, PC.inkGold, 70)
    drawScaledLeft(g, font, '포획 범위 ×' + fmtMul(r0.boxMult).substring(1) + ' · 충전 ' + fmtMul(r0.chargeMult), x2 + 32, y2 + 25, 0.72, PC.inkFaint, 160)
    drawScaledLeft(g, font, '감쇠 ' + fmtMul(r0.decayMult) + ' · 입질 ' + fmtMul(r0.biteMult), x2 + 32, y2 + 34, 0.72, PC.inkFaint, 160)
    var bx = x2 + w2 - 6 - 48
    if (own1 > 0) {
      drawChipP(g, font, bx + 2, y2 + 13, '보유 ' + own1, PC.sage, PC.offwhite)
    } else {
      var bh = inRect(vx, vy, bx, y2 + 13, 48, 18)
      drawSellButton(g, font, bx, y2 + 13, 48, 18, '구매', bh, busy)
      pushClick(bx, y2 + 13, 48, 18, 'buy:' + r0.base + ':1')
    }
    // 안내 박스
    fillRect(g, 264, 108, 254, 140, PC.card)
    boxBorderP(g, 264, 108, 254, 140, PC.lineSoft)
    fillRect(g, 264, 108, 3, 140, PC.sage)
    drawScaledLeft(g, font, '낚싯대 강화는 [낚싯대 커스텀 › 강화] 탭에서!', 274, 112, 0.95, PC.sageDeep, 238)
    var info = [
      '· 소모 재화: 원(돈)만 — 강화석·촉매 없음',
      '· 결과: 성공 또는 유지뿐 (실패 시 레벨 그대로)',
      '· 하락 0% · 파괴 0% — 낚싯대가 부서지지 않음',
      '· Lv.2~10 낚싯대는 이 상점에서 직접 살 수 없음',
      '· Lv.1 나무 → 2 대나무 → 3 청동 → 4 심해 → 5 용왕',
      '· 6 성운 → 7 진홍 용린 → 8 만년설 → 9 일식 → 10 천상',
      '· Lv.10 천상의 신성 낚싯대 ★각성이 최고 단계',
      '· 파츠(찌·릴·낚싯줄·바늘 20종)는 [낚싯대 커스텀] 탭에서',
      '· 미끼는 여기서 구매 → [커스텀 › 미끼]에서 장착'
    ]
    for (var ii = 0; ii < info.length; ii++) {
      drawScaledLeft(g, font, info[ii], 274, 126 + ii * 13, 0.8, ii === 0 ? PC.sageDeep : PC.inkSoft, 238)
    }

    // 아래 — 잔액 · 메시지 · 안내(2줄) — 패널 안쪽 폭(WIN_W − 36) 기준으로 자동 축소라 오른쪽 잘림 0, ← 메뉴로 버튼(y=276) 위
    if (shop.msg) {
      var mcol = shop.msgKind === 'err' ? PC.red : PC.sageDeep
      drawScaledLeft(g, font, shop.msg, 18, 258, 0.95, mcol, WIN_W - 36)
    } else {
      drawScaledLeft(g, font, '미끼는 미니게임 시작 순간 1개 소모됩니다 (실패·도망 시에도 돌아오지 않음)', 18, 255, 0.8, PC.inkFaint, WIN_W - 36)
      drawScaledLeft(g, font, '낚싯대 강화는 [낚싯대 커스텀 › 강화] 탭에서 합니다', 18, 265, 0.8, PC.inkFaint, WIN_W - 36)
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
    rodUi.rodLv = 0
    rodUi.rodBase = ''
    rodUi.rodName = ''
    rodUi.nextLv = 0
    rodUi.nextBase = ''
    rodUi.nextName = ''
    rodUi.nextCost = 0
    rodUi.nextSucc = 0
    rodUi.nextStay = 0
    rodUi.partsOwned = {}
    rodUi.partsEquip = {}
    rodUi.stBox = 1
    rodUi.stCharge = 1
    rodUi.stDecay = 1
    rodUi.stBite = 1
    rodUi.stBig = 1
    rodUi.stLine = 0
    rodSub = 'enh'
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
          if (act.indexOf('subtab:') === 0) {
            var ns = act.substring(7)
            if (ns === 'enh' || ns === 'bobber' || ns === 'reel' || ns === 'line' || ns === 'hook' || ns === 'bait') rodSub = ns
            rodUi.msg = ''; rodUi.msgKind = ''
            playUiClick(1.05)
            return true
          }
          if (act === 'enhance') {
            if (!(rodUi.rodLv >= 1)) { rodUi.msg = '낚시 상점에서 Lv.1 나무 낚싯대를 먼저 구매해 주세요.'; rodUi.msgKind = 'err'; playUiClick(0.8); return true }
            if (rodUi.rodLv >= 10) { rodUi.msg = '이미 최고 단계(Lv.10 ★각성)예요.'; rodUi.msgKind = 'err'; playUiClick(0.8); return true }
            if (rodUi.balance >= 0 && rodUi.balance < rodUi.nextCost) { rodUi.msg = '잔액이 부족해요. (' + F.comma(rodUi.nextCost) + '원 필요 · 보유 ' + F.comma(rodUi.balance) + '원)'; rodUi.msgKind = 'err'; playUiClick(0.8); return true }
            rodUi.msg = ''; rodUi.msgKind = ''
            doRodEnhance()
            return true
          }
          if (act.indexOf('part_buy:') === 0) { doPartBuy(act.substring(9)); return true }
          if (act.indexOf('part_equip:') === 0) { doPartEquip(act.substring(11)); return true }
          if (act === 'part_same') { playUiClick(1.0); return true }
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
    NetworkEvents.dataReceived(CH_PLAYER_PARTS, function (event) {
      safe('pkt_player_parts', function () { onPlayerPartsPacket(event) })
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
      return { loaded: rodUi.loaded, equip: rodUi.equip, baits: rodUi.baits, rods: rodUi.rods, balance: rodUi.balance, msg: rodUi.msg, msgKind: rodUi.msgKind,
        rodLv: rodUi.rodLv, rodBase: rodUi.rodBase, rodName: rodUi.rodName, nextLv: rodUi.nextLv, nextBase: rodUi.nextBase, nextName: rodUi.nextName,
        nextCost: rodUi.nextCost, nextSucc: rodUi.nextSucc, nextStay: rodUi.nextStay, partsOwned: rodUi.partsOwned, partsEquip: rodUi.partsEquip,
        stBox: rodUi.stBox, stCharge: rodUi.stCharge, stDecay: rodUi.stDecay, stBite: rodUi.stBite, stBig: rodUi.stBig, stLine: rodUi.stLine, sub: rodSub }
    }
    F.cli.setRodSub = function (s) { rodSub = String(s || 'enh'); return rodSub }
    F.cli.rodSub = function () { return rodSub }
    F.cli.minigame = function () { return mg }
    F.cli.setHold = function (h) { setHold(h); return mg ? mg.hold : null }
    F.cli.reelSound = function () { return reelSoundState() }
    F.cli.resetReelSound = function () { resetReelSound(); return true }
    F.cli.result = function () { return result }
  } catch (eCli) {}

  // HUD 편집 등록(2026-12-30) — 낚시 미니게임 · 포획 결과 · 낚시대회 현황
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('fishing_minigame', {
        label: '낚시 미니게임',
        bounds: function (sw, sh) { return minigameBounds(sw, sh) }
      })
      HudEditApi.register('fishing_result', {
        label: '낚시 포획 결과',
        bounds: function (sw, sh) { return resultBounds(sw, sh) }
      })
      HudEditApi.register('fishing_contest', {
        label: '낚시대회 현황',
        bounds: function (sw, sh) { return contestBounds(sw, sh) }
      })
    }
  } catch (eHeReg) {}

  try {
    console.info(TAG + '클라 v2 준비 완료 — 원신식 장력 밀당 미니게임 · 미끼/낚싯대 툴팁 · 4탭 허브(판매/상점/낚싯대 커스텀/도감)')
  } catch (eI) {}
})()
