// kubejs/client_scripts/RpgHud_Client_v1.js
// ✨ RRPG 전용 RPG HUD — 5번 · 울트라 미니멀 클린 (FF14풍 · 노 프레임 · 하단 정중앙 납작 2단) (v1 · 2026-12-23)
//   필요: startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         (선택) startup_scripts/SkillTab_Shared_v1.js — 단축키 라벨용 SkillTabCore.bindingOfSkill
//         (선택) client_scripts/RpgPotionQuick_Client_v1.js — 물약 개수/쿨타임 (RpgPotion.cli)
//         server_scripts/RpgCombatHud_Server_v1.js (rpg:hud_cd) · RpgLevel_Server_v1.js (rpg:state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서만 바닐라 HUD 레이어 6종(player_health · armor_level · food_level ·
//      experience_bar · experience_level · hotbar)과 AppleSkin 오버레이 레이어 6종(appleskin:food_offset ·
//      hunger_restored · saturation_level · exhaustion_level · health_offset · health_restored)을 취소한다.
//      (모험 월드는 배고픔 기능이 없다 — 허기·포만감 아이콘·회복 미리보기를 100% 숨긴다. 서버는 RpgNoHunger_Server_v1.js)
//      크로스헤어 · 채팅 · 보스바 · 액션바 · 공기(물속)·탈것 체력은 유지. 생활 월드(RRPG 밖)에서는 아무 레이어도
//      취소하지 않는다 → 100% 기본 마크 UI.
//   2) 그 자리에 5번 시안(울트라 미니멀 클린) HUD 를 그린다 (RenderGuiEvent$Post · LOW).
//      설계 단위 560×132 · 하단 정중앙 · 위 줄 스킬 5칸 / 아래 줄 Lv · HP · MP · EXP · 포션 2칸
//      · 두꺼운 외곽 테두리·판 배경 없이 「드롭 섀도우 + 얇고 선명한 직선 바」만 (노 프레임 · 최고 개방감)
//      · 위 줄: 떠 있는 스킬 5칸 (스킬 아이콘 타일 + 드롭 섀도우 + 깔끔한 키캡 글자 R/M4/E/V/G · 무기 트리 뱃지 없음)
//          쿨타임(덮개 + 남은 초 '3.2s' + 하단 진행 게이지) · 잠금(자물쇠 + Lv.N) · 마나 부족 · 발동 금빛 섬광 ·
//          법사 프라이밍(황금 이중 발광 + 원소색 내부 링 + ▶ 마커) · 단축키는 SkillTabCore.bindingOfSkill
//      · 아래 줄 왼쪽: 레벨 — 크리스탈/보석 아이콘 삭제. 'Lv.'(작게) + 숫자(크고 선명한 볼드)만 세로 정중앙
//          (Lv.1 / 20 / 100 모두 열 폭 안에 자동 축소 · 잘림 0)
//      · 아래 줄 가운데: 얇은 직선 바 3개 — HP(로즈/레드 · 흡수 금색 이어붙임 · 피격 섬광 · 저체력 맥박),
//          MP(맑은 블루 · 저마나 보라 · 사용 번쩍임), EXP(얇은 골드/화이트 띠 · 'EXP 현재 / 필요' · % · 만렙 MAX)
//          라벨·수치는 바 위쪽에 깔끔하게(라벨 왼쪽 · 수치 오른쪽 끝 정렬)
//      · 아래 줄 오른쪽: 전용 포션 2칸 — [1] HP · [2] MP (프레임 선 없는 떠 있는 플라스크 · 개수 ×N · 쿨타임 덮개/초/게이지)
//      · 포션 [2] MP 바로 위: 회피기(스텝·구르기 공유) 쿨타임 아이콘 1칸 — dodge_step/_dim 64×64 (글씨 라벨 없음)
//          실루엣 자체가 마스크(어두운 빈 실루엣 위에 밝은 실루엣을 아래→위 부분 UV blit로 0→1 채움) ·
//          준비 100% + 쿨 종료 순간 1회 은은한 플래시 · 남은 초(0.1)는 아이콘 하단 안쪽에만
//          상태는 RpgSkill.combatMotionClient.getDodgeCooldown(now) 읽기 전용(공유 쿨 · 도적 +20% 반영)
//   ※ 기존 RpgSkill_Client_v1.js 의 마나 바는 이 파일로 통합했다(중복 표시 없음).
//   ※ 새 단축키는 없다. 생활 월드에서는 HUD 자체를 그리지 않는다.
//   ※ GUI 스케일(1080p GUI 2·3·4 · 창모드)에 따라 HUD 크기를 비례 보정해
//      화면 좌우·상단 안에 들어오게 맞춘다. 채팅·액션바·법사 캐스팅 바는 HUD 맨 윗줄 위로 올린다.
//   ※ 정적 요소(스킬 타일 그림자 · 아래 줄 드롭 섀도우 · 플라스크)만 rrpg_hud/*.png 로 미리 굽고
//      나머지는 fill 로 그린다 — Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 ·
//      drawString 시그니처 명시 · 블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  var TAG = '[RPGHUD] '
  var DIM = (R && R.DIM) ? R.DIM : 'kubejs:rrpg'
  var MAX_LEVEL = (R && R.MAX_LEVEL) ? R.MAX_LEVEL : 100
  var CH_STATE = 'rpg:state'
  var CH_CD = 'rpg:hud_cd'
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  // 숨기는 바닐라 GUI 레이어 — NeoForge 1.21.1 VanillaGuiLayers 실제 ID (javap 확인)
  var HIDE_LAYERS = {
    'minecraft:player_health': true,
    'minecraft:armor_level': true,
    'minecraft:food_level': true,
    'minecraft:experience_bar': true,
    'minecraft:experience_level': true,
    // 2026-12-23: RRPG 에서는 바닐라 핫바(퀵슬롯 9칸)도 숨긴다 — 1번 칸 고정 + 하단 중앙 HUD.
    //   생활 월드에서는 isRrpgClient() 가 false 라 아무 레이어도 취소하지 않는다(기본 마크 핫바 복귀).
    'minecraft:hotbar': true,
    // 2026-12-24: AppleSkin 3.0.9 실제 레이어 ID — HUDOverlayHandler.register 의 RegisterGuiLayersEvent 바이트코드(javap)로 실측.
    //   · appleskin:food_offset          (food_level 아래) — 배고픔 아이콘 위치 오프셋 레이어
    //   · appleskin:hunger_restored      (food_level 위)   — 음식 먹을 때 배고픔 회복 미리보기(반짝이는 아이콘)
    //   · appleskin:saturation_level     (food_level 위)   — 포만감(황금 아이콘) 오버레이
    //   · appleskin:exhaustion_level     (food_level 아래) — 소모 게이지 오버레이
    //   · appleskin:health_offset        (player_health 아래) — 체력 회복 미리보기 오프셋
    //   · appleskin:health_restored      (player_health 위)   — 체력 회복 미리보기(반짝이는 하트)
    //   모험 월드에는 배고픔 기능이 없고(RpgNoHunger_Server_v1.js) 체력바는 이 HUD 가 그리므로 6종 모두 취소.
    //   생활 월드에서는 isRrpgClient() 가 false 라 취소하지 않는다(AppleSkin 100% 정상).
    'appleskin:food_offset': true,
    'appleskin:hunger_restored': true,
    'appleskin:saturation_level': true,
    'appleskin:exhaustion_level': true,
    'appleskin:health_offset': true,
    'appleskin:health_restored': true
  }
  var LAYER_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiLayerEvent$Pre'
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── 색 — 4번 다크 판타지 팔레트 (단조 철 · 청동/샴페인 금 · 크리스탈 로즈) ──
  var C = {
    ink: (0xFF07080A | 0),
    iron: (0xFF262A31 | 0),
    ironMid: (0xFF1B1D22 | 0),
    ironDk: (0xFF121418 | 0),
    ironDeep: (0xFF0A0B0D | 0),
    bronzeHi: (0xFFF0D590 | 0),
    bronze: (0xFFC49A52 | 0),
    bronzeMid: (0xFF8C6A34 | 0),
    bronzeDk: (0xFF5C4424 | 0),
    bronzeDeep: (0xFF2E1F0E | 0),
    cream: (0xFFF6EFD9 | 0),
    creamDim: (0xFFCBBE9E | 0),
    grey: (0xFFA8A294 | 0),
    greyDk: (0xFF6E685E | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    goldDk: (0xFF9A7220 | 0),
    ready: (0xFF3DDC84 | 0),
    readyHi: (0xFF9CFFC0 | 0),
    skyBlue: (0xFF9CC8FF | 0),
    hpHi: (0xFFF06A5A | 0),
    hpMain: (0xFFC53A36 | 0),
    hpLo: (0xFF5A1014 | 0),
    hpLowHi: (0xFFFFA46B | 0),
    hpLowMain: (0xFFE2583C | 0),
    hpLowLo: (0xFF7C2418 | 0),
    hpTrack: (0xFF1B0F10 | 0),
    absorbMain: (0xFFE8C34A | 0),
    absorbHi: (0xFFFBE58A | 0),
    absorbLo: (0xFF9C7A1F | 0),
    mpHi: (0xFF6FB2F0 | 0),
    mpMain: (0xFF3B6EC0 | 0),
    mpLo: (0xFF122852 | 0),
    mpLowHi: (0xFFB49AE0 | 0),
    mpLowMain: (0xFF7B5BA6 | 0),
    mpLowLo: (0xFF463262 | 0),
    mpTrack: (0xFF0E1520 | 0),
    xpHi: (0xFFFFE79C | 0),
    xpMain: (0xFFD6A444 | 0),
    xpLo: (0xFF8F6420 | 0),
    xpTrack: (0xFF1E1913 | 0),
    cryHi1: (0xFFFFD2CE | 0),
    cryHi2: (0xFFDE6E86 | 0),
    cryMid1: (0xFFCC5272 | 0),
    cryMid2: (0xFF983056 | 0),
    cryLo2: (0xFF3E1026 | 0),
    white: (0xFFFFFFFF | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 클라 상태 — rpg:state(레벨·경험치·직업·마나) · rpg:hud_cd(스킬 쿨타임)
  // ══════════════════════════════════════════════════════════════
  var srvState = null   // { level, exp, need, job, mana, manaMax, at }
  var cdState = null    // { job, level, mana, manaMax, inRrpg, skills:[{id,until,cdMs}], at }
  var cdUntil = {}      // 스킬 id → 쿨타임 끝 시각(클라 Date.now 기준 ms)
  var flashUntil = {}   // 스킬 id → 방금 발동 번쩍임 끝 시각

  function dataNum(d, key, defVal) {
    if (!d) return defVal
    var v = NaN
    try { v = Number(d.getDouble(key)) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(d[key]) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(d.getInt(key)) } catch (e2) { v = NaN } }
    return isNaN(v) ? defVal : v
  }
  function dataStr(d, key) {
    if (!d) return ''
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e0) { s = '' }
    if (!s) { try { s = String(d[key] === undefined || d[key] === null ? '' : d[key]) } catch (e1) { s = '' } }
    if (s === 'null' || s === 'undefined') s = ''
    return s
  }
  function onStatePacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var lv = Math.floor(dataNum(d, 'level', 0))
      if (!(lv >= 0)) lv = 0
      if (lv > MAX_LEVEL) lv = MAX_LEVEL
      srvState = {
        level: lv,
        exp: Math.max(0, Math.floor(dataNum(d, 'exp', 0))),
        need: Math.max(0, Math.floor(dataNum(d, 'need', 0))),
        job: dataStr(d, 'job'),
        mana: Math.max(0, dataNum(d, 'mana', 0)),
        manaMax: Math.max(0, dataNum(d, 'manaMax', 0)),
        at: Date.now()
      }
    } catch (e) { logOnce('state', e) }
  }
  function onCdPacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var now = Date.now()
      var job = dataStr(d, 'job')
      var lv = Math.floor(dataNum(d, 'level', 0))
      if (!(lv >= 0)) lv = 0
      if (lv > MAX_LEVEL) lv = MAX_LEVEL
      var skills = []
      var nextUntil = {}
      var i, id, rem, cdms, until, old
      // 스킬 슬롯 최대 64칸 (s0..s63) — 서버가 보유(투자 Lv.1 이상) 스킬 목록을 보내고, 빈 칸은 "" 라 건너뛴다
      for (i = 0; i < 64; i++) {
        id = dataStr(d, 's' + i)
        if (!id) break
        rem = dataNum(d, 's' + i + 'rem', 0)
        cdms = Math.max(1, dataNum(d, 's' + i + 'cd', 0))
        until = rem > 0 ? now + rem : 0
        skills.push({ id: id, until: until, cdMs: cdms, lv: Math.max(0, Math.floor(dataNum(d, 's' + i + 'lv', 0))) })
        nextUntil[id] = until
        old = cdUntil[id] || 0
        if (until > old + 300 && until > now) flashUntil[id] = now + 350
      }
      cdUntil = nextUntil
      cdState = {
        job: job,
        level: lv,
        mana: Math.max(0, dataNum(d, 'mana', 0)),
        manaMax: Math.max(0, dataNum(d, 'manaMax', 0)),
        inRrpg: dataNum(d, 'inRrpg', 0) !== 0,
        skills: skills,
        at: now
      }
    } catch (e) { logOnce('cd', e) }
  }
  try {
    NetworkEvents.dataReceived(CH_STATE, function (event) { onStatePacket(event) })
  } catch (eReg1) { console.error(TAG + ' rpg:state 등록 실패: ' + eReg1) }
  try {
    NetworkEvents.dataReceived(CH_CD, function (event) { onCdPacket(event) })
  } catch (eReg2) { console.error(TAG + ' rpg:hud_cd 등록 실패: ' + eReg2) }
  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function () {
        srvState = null
        cdState = null
        hotbarMode = false   // 접속하면 바닐라 핫바 모드 OFF 로 시작
        cdUntil = {}
        flashUntil = {}
        lastHp = -1
        hitFlashUntil = 0
        lastMana = -1
        manaFlashUntil = 0
        dodgeFlashUntil = 0
        dodgeWasActive = false
        dodgeLastStartedAt = 0
        dodgeCdSnap = null
      })
    }
  } catch (eReg3) {}

  function resolveState() {
    var lv = 0, exp = 0, need = 0, job = '', mana = 0, manaMax = 0
    if (srvState) {
      lv = srvState.level; exp = srvState.exp; need = srvState.need
      job = srvState.job; mana = srvState.mana; manaMax = srvState.manaMax
    }
    if (cdState && (!srvState || cdState.at >= srvState.at)) {
      job = cdState.job
      mana = cdState.mana
      manaMax = cdState.manaMax
      lv = cdState.level
    }
    var maxed = lv >= MAX_LEVEL
    if (maxed) { exp = 0; need = 0 }
    else if (!(need > 0)) {
      try { if (R && typeof R.expNeed === 'function') need = R.expNeed(lv) } catch (eN) { need = 0 }
      if (!(need > 0)) need = 80
    }
    return {
      level: lv, exp: Math.max(0, exp), need: need, job: String(job || ''),
      mana: Math.max(0, Math.floor(mana)), manaMax: Math.max(0, Math.floor(manaMax)),
      maxed: maxed
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 차원 · 화면 좌표 · 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var __dimCache = null // 파일별 차원 캐시 (global 대입은 클라 스크립트에서 크래시)
  function clientDimId() {
    var __now = Date.now()
    var __c = __dimCache
    if (__c && (__now - __c.at) < 250) return __c.id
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
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // ══════════════════════════════════════════════════════════════
  // 1.5) 2026-12-25 ` 키 — 바닐라 핫바 모드 토글 (RRPG · RRPG 보스 차원 전용)
  //   · OFF(기본 전투 모드): 바닐라 핫바 숨김 · 휠/1~9 잠금(1번 칸 고정) · 지정 스킬 발동 · 포션 [1]/[2]
  //   · ON (바닐라 핫바 모드): 하단 1~9 바닐라 핫바 표시 · 휠/1~9 로 슬롯 선택(바닐라 그대로)
  //                            · 스킬 발동 잠금(SkillTab_Client) · 포션 [1]/[2] 만 작동(RpgPotionQuick)
  //   · 생활 월드에서는 절대 켜지지 않는다 — RRPG 를 나가면 자동 OFF.
  //   · 다른 클라 스크립트(VoiceGroup_Client · RpgPotionQuick_Client · SkillTab_Client)는
  //     RpgLevel.cli.vanillaHotbarMode() / vanillaHotbarToggle() 로 읽고 토글한다.
  // ══════════════════════════════════════════════════════════════
  var hotbarMode = false
  var HOTBAR_LIFT_PX = 24   // 바닐라 핫바 22 + 여유 2 (논리 px) — ON 일 때 상단 HUD·채팅·액션바를 이만큼 올린다
  function vanillaHotbarMode() { return hotbarMode && isRrpgClient() }
  function vanillaHotbarLift() { return vanillaHotbarMode() ? HOTBAR_LIFT_PX : 0 }
  function hotbarModeNotice(on) {
    try {
      if (typeof mc.player.displayClientMessage === 'function') {
        // 2026-12-25 형락님 — 짧고 깔끔하게: 핫바 열림(ON) = 일반 모드 · 핫바 닫힘(OFF) = 전투 모드
        mc.player.displayClientMessage(Text.of(on ? '§a일반 모드' : '§6전투 모드'), true)
      }
    } catch (eN) {}
  }
  function vanillaHotbarSet(on, silent) {
    var next = !!on && isRrpgClient()
    if (next === hotbarMode) return hotbarMode
    hotbarMode = next
    if (!hotbarMode) {
      // 전투 모드로 돌아오면 무기 칸(0번) 고정 + 바닐라 핫바 키 클릭 대기열 정리
      try { drainHotbarKeyClicks() } catch (e0) {}
      try { drainDropClicks() } catch (e0b) {}
      try { forceSlotZero() } catch (e1) {}
    }
    try { if (!silent) hotbarModeNotice(hotbarMode) } catch (e2) {}
    return hotbarMode
  }
  function vanillaHotbarToggle() { return vanillaHotbarSet(!hotbarMode, false) }
  try {
    if (R && R.cli) {
      R.cli.vanillaHotbarMode = vanillaHotbarMode
      R.cli.vanillaHotbarToggle = vanillaHotbarToggle
      R.cli.vanillaHotbarSet = vanillaHotbarSet
      R.cli.vanillaHotbarLift = vanillaHotbarLift
      R.cli.debugHotbarMode = function () { return hotbarMode }
    }
  } catch (eClr) {}
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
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
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var w = strWidth(font, text)
    drawStr(g, font, text, Math.round(cx - w / 2), y, color, shadow)
  }
  var widthCache = {}
  var widthCacheN = 0
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    if (widthCacheN > 400) { widthCache = {}; widthCacheN = 0 }
    widthCache[s] = w
    widthCacheN++
    return w
  }
  function withAlpha(rgb, a) {
    var aa = Math.round(Number(a) || 0)
    if (aa < 0) aa = 0
    if (aa > 255) aa = 255
    return ((aa << 24) | (rgb & 0xFFFFFF)) | 0
  }
  function clamp01(v) {
    var n = Number(v)
    if (!isFinite(n)) return 0
    if (n < 0) return 0
    if (n > 1) return 1
    return n
  }
  function mixRgb(c1, c2, t) {
    var k = clamp01(t)
    var r = Math.round((((c1 >> 16) & 0xFF) * (1 - k)) + (((c2 >> 16) & 0xFF) * k))
    var g = Math.round((((c1 >> 8) & 0xFF) * (1 - k)) + (((c2 >> 8) & 0xFF) * k))
    var b = Math.round(((c1 & 0xFF) * (1 - k)) + ((c2 & 0xFF) * k))
    return ((0xFF000000 | (r << 16) | (g << 8) | b) | 0)
  }
  function drawDiamond(g, cx, cy, r, color) {
    var x = Math.round(cx), y = Math.round(cy), rr = Math.round(Number(r) || 0)
    if (rr <= 0) { fillRect(g, x, y, 1, 1, color); return }
    var dy, half
    for (dy = -rr; dy <= rr; dy++) {
      half = rr - Math.abs(dy)
      fillRect(g, x - half, y + dy, half * 2 + 1, 1, color)
    }
  }
  function drawPix(g, rows, pal, x, y) {
    var r, c, ch, col, runCh, runStart
    for (r = 0; r < rows.length; r++) {
      var row = rows[r]
      runCh = null; runStart = 0
      for (c = 0; c <= row.length; c++) {
        ch = (c < row.length) ? row.charAt(c) : '.'
        if (ch !== runCh) {
          if (runCh !== null && runCh !== '.') {
            col = pal[runCh]
            if (col !== undefined) fillRect(g, x + runStart, y + r, c - runStart, 1, col)
          }
          runCh = ch; runStart = c
        }
      }
    }
  }
  // 픽셀 아이콘을 배율(k)로 확대해 그린다 (pose 스케일 — GUI 스케일과 무관하게 같은 비율)
  function drawPixScaled(g, rows, pal, x, y, k) {
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (kk > 0.985 && kk < 1.015) { drawPix(g, rows, pal, Math.round(x), Math.round(y)); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(kk, kk, 1)
      drawPix(g, rows, pal, 0, 0)
      try { g.pose().popPose() } catch (eP1) {}
    } catch (e) { drawPix(g, rows, pal, Math.round(x), Math.round(y)) }
  }
  // 배율(k) 글자 — k≈1 이면 일반 drawString 그대로
  function drawScaled(g, font, text, x, y, color, shadow, k) {
    var s0 = String(text === undefined || text === null ? '' : text)
    if (!s0) return
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (kk > 0.985 && kk < 1.015) { drawStr(g, font, s0, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(kk, kk, 1)
      drawStr(g, font, s0, 0, 0, color, shadow)
      try { g.pose().popPose() } catch (eP2) {}
    } catch (e) { drawStr(g, font, s0, x, y, color, shadow) }
  }
  // 정렬(l/c/r) + 최대 폭(maxW)에 맞춰 필요하면 더 줄여 그린다. 실제 그린 폭(px)을 돌려준다.
  function drawScaledAt(g, font, text, x, y, color, shadow, k, align, maxW) {
    var t = String(text === undefined || text === null ? '' : text)
    if (!t) return 0
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    var w = strWidth(font, t) * kk
    if (maxW && maxW > 0 && w > maxW && w > 0) { kk = kk * (maxW / w); w = maxW }
    var x0 = x
    if (align === 'c') x0 = x - w / 2
    else if (align === 'r') x0 = x - w
    drawScaled(g, font, t, Math.round(x0), y, color, shadow, kk)
    return w
  }
  // 세로로 쌓인 여백이 있는 둥근(모서리 깎인) 사각형 채우기 — 철제 프레임 기본 도형
  function fillChamfer(g, x, y, w, h, ch, col) {
    var ww = Math.round(w), hh = Math.round(h), c2 = Math.round(ch)
    var xx = Math.round(x), yy = Math.round(y)
    if (ww <= 0 || hh <= 0) return
    if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return }
    if (c2 * 2 > hh) c2 = Math.floor(hh / 2)
    if (c2 * 2 > ww) c2 = Math.floor(ww / 2)
    if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return }
    var r
    for (r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + r, ww - 2 * (c2 - r), 1, col)
    fillRect(g, xx, yy + c2, ww, hh - 2 * c2, col)
    for (r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + hh - 1 - r, ww - 2 * (c2 - r), 1, col)
  }
  // 청동 테두리 + 어두운 면 판때기 (키캡 · 물약 칩)
  function drawPlate(g, x, y, w, h, ch, borderCol, fillCol) {
    var c2 = Math.max(0, Math.round(ch))
    fillChamfer(g, x, y, w, h, c2, borderCol)
    fillChamfer(g, x + 1, y + 1, w - 2, h - 2, c2 > 0 ? c2 - 1 : 0, fillCol)
  }
  // ── 미리 구운 HUD 텍스처 (매 프레임 fill 수백 번 → blit 1회) ─────────
  //   pack/kubejs/assets/kubejs/textures/gui/rrpg_hud/*.png (rpghud_qa/gen_hud_textures.py 로 생성)
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var TEX_BASE = 'kubejs:textures/gui/rrpg_hud/'
  //   2026-12-23 5번 울트라 미니멀 클린: 판/프레임/크리스탈/게이지 배경 텍스처 제거 →
  //   떠 있는 스킬 타일(그림자 포함) · 아래 줄 드롭 섀도우 · 플라스크(그림자 포함)만 텍스처로 미리 굽는다.
  var TEX_FILE = {
    skillTile: 'v5_skill_tile.png', panelShadow: 'v5_shadow_panel.png',
    potionHp: 'v5_potion_hp.png', potionMp: 'v5_potion_mp.png',
    icons: 'icons_skills.png', misc: 'icons_misc.png',
    dodgeStep: 'dodge_step.png', dodgeStepDim: 'dodge_step_dim.png'
  }
  var TEX_PX = {
    skillTile: [208, 208], panelShadow: [1144, 132],
    potionHp: [176, 176], potionMp: [176, 176],
    icons: [384, 192], misc: [128, 32],
    dodgeStep: [64, 64], dodgeStepDim: [64, 64]
  }
  var texRLs = {}
  var texOK = {}
  var texRetryAt = {}
  // ── 알파 블렌딩 가드 (2026-12-24) ──────────────────────────────────
  //   NeoForge 1.21.1 RenderGuiEvent$Post 는 앞선 GUI 레이어가 남긴 GL 상태를 물려받아
  //   GL_BLEND 가 꺼져 있을 수 있다. 그대로 g.blit() 하면 반투명 PNG(그림자·타일·플라스크)의
  //   알파가 무시되어 RGB(검정)가 불투명한 검정 사각형으로 덮인다(1.5.39 인게임 증상).
  //   → v5_* 텍스처 blit 전마다 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,1) 을 명시하고,
  //     blit 가 끝나면 셰이더 색을 원래 값으로 되돌린다. 블렌드는 바닐라 GUI 표준 상태(켜짐)로 남긴다.
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var blendErrLogged = false
  function blendBegin() {
    var prev = null
    var c = null
    if (!RenderSysCls) return prev
    try {
      c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { if (!blendErrLogged) { blendErrLogged = true; console.error(TAG + ' 블렌드 켜기 실패: ' + eB) } }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    if (prev && prev.length >= 4) {
      try { RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3]) } catch (e0) {}
    } else {
      try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (e1) {}
    }
    // blit 가 내부에서 바꾼 블렌드 상태를 바닐라 GUI 기본값으로 되돌린다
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
    var v = texOK[name]
    if (v === true) return true
    if (v === false) {
      var nowT = Date.now()
      if (nowT - (texRetryAt[name] || 0) < 5000) return false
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
  function blitFull(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    var px = TEX_PX[name]
    if (!rl || !px) return false
    var x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(w), h0 = Math.round(h)
    var ok = false
    var prev = blendBegin()
    try {
      try {
        g.blit(rl, x0, y0, w0, h0, 0, 0, px[0], px[1], px[0], px[1])
        ok = true
      } catch (e1) {
        try { g.blit(rl, x0, y0, 0, 0, w0, h0, px[0], px[1]); ok = true } catch (e2) {}
      }
    } finally { blendEnd(prev) }
    return ok
  }
  function blitUV(g, name, x, y, w, h, u, v, uw, vh) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    var px = TEX_PX[name]
    if (!rl || !px) return false
    var x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(w), h0 = Math.round(h)
    var ok = false
    var prev = blendBegin()
    try {
      try { g.blit(rl, x0, y0, w0, h0, u, v, uw, vh, px[0], px[1]); ok = true } catch (e1) {}
    } finally { blendEnd(prev) }
    return ok
  }
  // 소형 픽셀 아이콘 아틀라스(icons_misc.png — 4칸 × 8×8 design ×4 = 32px 셀)
  var MISC_UV = { heart: [0, 7, 6], drop: [32, 6, 7], star: [64, 5, 5], lock: [96, 7, 8] }
  function drawMiscIcon(g, which, x, y, k) {
    var uv = MISC_UV[which]
    if (!uv) return false
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (blitUV(g, 'misc', Math.round(x), Math.round(y), uv[1] * kk, uv[2] * kk, uv[0], 0, uv[1] * 4, uv[2] * 4)) return true
    if (which === 'heart') drawPixScaled(g, PIX_HEART, PAL_HEART, x, y, kk)
    else if (which === 'drop') drawPixScaled(g, PIX_DROP, PAL_DROP, x, y, kk)
    else if (which === 'star') drawPixScaled(g, PIX_STAR, PAL_STAR, x, y, kk)
    else if (which === 'lock') drawPixScaled(g, PIX_LOCK, PAL_LOCK, x, y, kk)
    return false
  }
  // 25종 스킬 아이콘 아틀라스 (icons_skills.png — 8열 × 12×12 design ×4 = 48px 셀)
  var ICON_UV = {
    shield_rush: [0, 0], whirl_slash: [1, 0], backstab: [2, 0], shadow_step: [3, 0],
    pierce_shot: [4, 0], multi_shot: [5, 0], fireball: [6, 0], lightning: [7, 0],
    heal_field: [0, 1], barrier: [1, 1], earth_shatter: [2, 1], iron_roar: [3, 1],
    lava_cleave: [4, 1], venom_flurry: [5, 1], smoke_veil: [6, 1], abyss_exec: [7, 1],
    gale_rain: [0, 2], vine_snare: [1, 2], star_meteor: [2, 2], frost_lance: [3, 2],
    meteor_fall: [4, 2], thunder_storm: [5, 2], pure_talisman: [6, 2], spirit_totem: [7, 2],
    immortal_palace: [0, 3]
  }

  // 스캔라인 다각형 채우기 (크리스탈 등)
  function fillPoly(g, pts, col) {
    var n = pts.length
    if (n < 3) return
    var minY = pts[0][1], maxY = pts[0][1], i
    for (i = 1; i < n; i++) {
      if (pts[i][1] < minY) minY = pts[i][1]
      if (pts[i][1] > maxY) maxY = pts[i][1]
    }
    var y0 = Math.floor(minY), y1 = Math.ceil(maxY)
    var y, yc, xs, a, b, ya, yb, t, j, xa, xb
    for (y = y0; y < y1; y++) {
      yc = y + 0.5
      xs = []
      for (i = 0; i < n; i++) {
        a = pts[i]; b = pts[(i + 1) % n]
        ya = a[1]; yb = b[1]
        if ((ya <= yc && yc < yb) || (yb <= yc && yc < ya)) {
          t = (yc - ya) / (yb - ya)
          xs.push(a[0] + (b[0] - a[0]) * t)
        }
      }
      if (xs.length < 2) continue
      xs.sort(function (p, q) { return p - q })
      for (j = 0; j + 1 < xs.length; j += 2) {
        xa = Math.round(xs[j]); xb = Math.round(xs[j + 1])
        if (xb > xa) fillRect(g, xa, y, xb - xa, 1, col)
      }
    }
  }
  // 사선 도형의 행 구간 채우기 — 같은 가로 오프셋이 이어지는 행은 한 번에 채운다.
  //   x0,yTop,w,h,skew: 도형 좌표 / dyA..dyB: 그릴 행 범위 / dx: 왼쪽 안쪽 여백 / wRow: 채울 폭
  function slantRowFill(g, x0, yTop, h, skew, dyA, dyB, dx, wRow, col) {
    if (!(wRow > 0)) return
    if (dyB > h) dyB = h
    if (dyA < 0) dyA = 0
    if (dyB <= dyA) return
    if (h <= 1) { fillRect(g, x0 + dx, yTop + dyA, wRow, dyB - dyA, col); return }
    var dy = dyA
    var span = h - 1
    while (dy < dyB) {
      var off = Math.round(skew * (1 - dy / span))
      var j = dy + 1
      while (j < dyB) {
        if (Math.round(skew * (1 - j / span)) !== off) break
        j++
      }
      fillRect(g, x0 + off + dx, yTop + dy, wRow, j - dy, col)
      dy = j
    }
  }

  // ── 소형 픽셀 아이콘 (하트 · 물방울 · 별 · 자물쇠 · 물약병) ─────────
  var PIX_HEART = [
    '.oo.oo.',
    'ohaaaho',
    'oaaaaao',
    '.oaaao.',
    '..oao..',
    '...o...'
  ]
  var PAL_HEART = { o: (0xFF3A0C0E | 0), a: (0xFFE46A5E | 0), h: (0xFFFFD2C8 | 0) }
  var PIX_DROP = [
    '..oo..',
    '.oaao.',
    '.oaao.',
    'oaaaao',
    'oaaaao',
    'oaabao',
    '.oooo.'
  ]
  var PAL_DROP = { o: (0xFF0C1A30 | 0), a: (0xFF9CC8FF | 0), b: (0xFFF0F8FF | 0) }
  var PIX_STAR = [
    '..o..',
    '.oho.',
    'ohaho',
    '.oho.',
    '..o..'
  ]
  var PAL_STAR = { o: (0xFF9A7220 | 0), h: (0xFFFFE79C | 0), a: (0xFFFFF6D0 | 0) }
  var PIX_LOCK = [
    '..ooo..',
    '.oo.oo.',
    '.oo.oo.',
    'ooooooo',
    'obbbbbo',
    'obbdbbo',
    'obbbbbo',
    'ooooooo'
  ]
  var PAL_LOCK = { o: (0xFFE0D6BE | 0), b: (0xFFA79C84 | 0), d: (0xFF2A2418 | 0) }
  var PIX_FLASK = [
    '..oo..',
    '..bb..',
    '.obbo.',
    'obhcbo',
    'ohccco',
    'occcco',
    '.ocbo.',
    '..oo..'
  ]
  var PAL_FLASK_HP = { o: (0xFF1A0C0E | 0), b: (0xFFC9D6E4 | 0), h: (0xFFFF9C94 | 0), c: (0xFFD63A3E | 0) }
  var PAL_FLASK_MP = { o: (0xFF0C1420 | 0), b: (0xFFC9D6E4 | 0), h: (0xFFA8D4FF | 0), c: (0xFF3B7AD0 | 0) }

  // ── 12×12 스킬 아이콘 50종 ──────────────────────────────────────
  var ICONS = {
    shield_rush: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4A78B8 | 0), b: (0xFF9CC8F0 | 0), c: (0xFFF2C94C | 0), d: (0xFF2B4569 | 0) },
      rows: [
        '............', '....oooo....', '...obbbbo...', '..obbbbbao..',
        '..obaaaabo..', '.obaaacaaao.', '.obaaacccao.', '.obaaacccao.',
        '.obdaaacado.', '..obdaaado..', '...obddoo...', '....oooo....'
      ]
    },
    whirl_slash: {
      pal: { o: (0xFF14110E | 0), a: (0xFFD98A3A | 0), b: (0xFFF7C873 | 0), c: (0xFFE5484D | 0), d: (0xFF8C4A1E | 0) },
      rows: [
        '....oooo....', '...obaaao...', '..obbaaaao..', '.obcaooaabo.',
        '.oboa..oaao.', 'obo..cc..oao', 'obo..cc..oao', '.oao..ao.ob.',
        '.obao..oabo.', '..oaaaoaao..', '...oaabbo...', '....oooo....'
      ]
    },
    backstab: {
      pal: { o: (0xFF14110E | 0), a: (0xFF8A6BB8 | 0), b: (0xFFC9B0EC | 0), c: (0xFFE5484D | 0), d: (0xFF4E3B6E | 0) },
      rows: [
        '..........oo', '.........obo', '........obao', '.......obao.',
        '......obao..', '.....obao...', '....obao....', '...ocao.....',
        '..ocoao.....', '.oocoo......', 'ocoo........', 'oo..........'
      ]
    },
    shadow_step: {
      pal: { o: (0xFF14110E | 0), a: (0xFF5B4B8A | 0), b: (0xFF9C8CE0 | 0), c: (0xFFF2C94C | 0), d: (0xFF241D3A | 0) },
      rows: [
        '....oooo....', '...obbbbo...', '..obaaaabo..', '.obaaaaaabo.',
        '.obaaooaabo.', '.oba.oo.abo.', '.obao..oabo.', '.obaaooaabo.',
        '..obaaaabo..', '...obbbbo...', '....oooo....', '............'
      ]
    },
    pierce_shot: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9A5C | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0), d: (0xFF2C5C35 | 0) },
      rows: [
        '............', '............', '.......ooo..', '......obcbo.',
        'oooooobcaaoo', 'ocbcaabbbaao', 'ocbcaabbbaao', 'oooooobcaaoo',
        '......obcbo.', '.......ooo..', '............', '............'
      ]
    },
    multi_shot: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9A5C | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0), d: (0xFF2C5C35 | 0) },
      rows: [
        '.....oo.....', '....obco....', '....obao....', '...ooboo....',
        '...obao..oo.', '.ooobao.obco', 'obcbaao.obao', 'obcbaaoobao.',
        'ocbcaaobao..', '.oooooao....', '....oo......', '............'
      ]
    },
    fireball: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFC94C | 0), c: (0xFFFFF2B0 | 0), d: (0xFF8C2A16 | 0) },
      rows: [
        '.....oooo...', '....obaaao..', '...obabbbao.', '..obabbcbao.',
        '..obabbcbao.', '.obaabbbbaao', '.obaabbbbaao', '.obaaabbaaao',
        '..obaaaaao..', '...oaaaao...', '....oooo....', '............'
      ]
    },
    lightning: {
      pal: { o: (0xFF14110E | 0), a: (0xFFF2C94C | 0), b: (0xFFFFF2B0 | 0), c: (0xFF7FB2F0 | 0), d: (0xFF9A7220 | 0) },
      rows: [
        '......oooo..', '.....obbbao.', '....obbaao..', '...obbaao...',
        '..obbaaoo...', '.obbbbbbbao.', '.oaaaabbao..', '...obaaao...',
        '..obaaao....', '..obaao.....', '..oao.......', '..oo........'
      ]
    },
    heal_field: {
      pal: { o: (0xFF14110E | 0), a: (0xFF35C97A | 0), b: (0xFF8CF0B4 | 0), c: (0xFFF4F1EA | 0), d: (0xFF1E7A49 | 0) },
      rows: [
        '............', '....oooo....', '...obbbbo...', '..obbccbbo..',
        '.oobcccccbo.', '.oaaccccaa..', '.oaaccccaa..', '..oacccao...',
        '...oacoa....', '..oo.o.oo...', '.oaoo.ooao..', '..oo...oo...'
      ]
    },
    barrier: {
      pal: { o: (0xFF14110E | 0), a: (0xFF3FA9B8 | 0), b: (0xFF9CE8F0 | 0), c: (0xFFF2C94C | 0), d: (0xFF1F5C66 | 0) },
      rows: [
        '....oooo....', '..oobbbboo..', '.obbaaaabbo.', '.obaaaaaabo.',
        'obaaaccaaaao', 'obaaacacaaao', 'obaaaaaaaaao', '.obaaaaaabo.',
        '.odaaaaaado.', '..odaaaado..', '...oddddo...', '....oooo....'
      ]
    },
    // ── 상위 스킬 15종 아이콘 (2026-12-22) ──
    earth_shatter: {
      pal: { o: (0xFF14110E | 0), a: (0xFFD98A3A | 0), b: (0xFFF7C873 | 0), c: (0xFFFFF2B0 | 0) },
      rows: [
        '.....o......', '....obo.....', '....obo.....', '.oo.obo.oo..',
        'obboabaobbo.', '.obbbbbbbo..', '..oobbboo...', '...oaaao....',
        '..ooccccoo..', '.occaaaccco.', '..ooaaaooo..', '...oaaao....'
      ]
    },
    iron_roar: {
      pal: { o: (0xFF14110E | 0), a: (0xFFF2C94C | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF7C873 | 0) },
      rows: [
        '....oooo....', '..ooaaaaoo..', '.oaaooooaao.', '.oaobbbboao.',
        'oaoboccoboao', 'oaobcoocboao', 'oaobcoocboao', 'oaoboccoboao',
        '.oaobbbboao.', '.oaaooooaao.', '..ooaaaaoo..', '....oooo....'
      ]
    },
    lava_cleave: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFF2B0 | 0), c: (0xFFE5484D | 0) },
      rows: [
        '.........oao', '........oaba', '.......oabao', '......oabaoc',
        '.....oabaoco', '....oabaoco.', '...oabaoco..', '..oabaoco...',
        '.oabaoco....', 'oabaoco.....', 'abaoco......', 'oaoco.......'
      ]
    },
    venom_flurry: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE5484D | 0), b: (0xFFB44CE0 | 0), c: (0xFF8CF0B4 | 0) },
      rows: [
        '......o.....', '.....oco....', '....o.oco...', '...obo.oco..',
        '.o..obo.oco.', 'oao..obo.oco', '.oao..obo.oc', '..oao..obo.o',
        '...oao..obo.', '....oao..o..', '.....oao....', '......o.....'
      ]
    },
    smoke_veil: {
      pal: { o: (0xFF14110E | 0), a: (0xFF6C55B8 | 0), b: (0xFFB8A0F0 | 0), c: (0xFFF04CC8 | 0), d: (0xFF3A3350 | 0) },
      rows: [
        '............', '............', '......ooo...', '....ooaaao..',
        '...odbaaaao.', '..odbbbaaao.', '.odddbdcaao.', '..odddddbo..',
        '...oadddo...', '....oooo....', '............', '............'
      ]
    },
    abyss_exec: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE5484D | 0), b: (0xFFB44CE0 | 0), c: (0xFFF4F1EA | 0) },
      rows: [
        '..o......o..', '.oao....obo.', 'oaaao..obbbo', '.oacaoobcbo.',
        '..oacabcbo..', '...oaccbo...', '...obccao...', '..obcbacao..',
        '.obcbooacao.', 'obbbo..oaaao', '.obo....oao.', '..o......o..'
      ]
    },
    gale_rain: {
      pal: { o: (0xFF14110E | 0), a: (0xFF2FB8C4 | 0), b: (0xFFA6F0E0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '..o...o..o..', '.oao.obooco.', 'obao.obcocbo', '.oao.obooco.',
        '.oao.obooco.', '.oao.obooco.', '.oao.obooco.', '.oao.obooco.',
        '.obo.oaoobo.', '..o...o..o..', '............', '............'
      ]
    },
    vine_snare: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4EBA6A | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '.....oo.....', '...oocaoo...', '..oaaooaao..', '.oaoobbooao.',
        '.oaobooboao.', 'oaobo..oboco', 'ocobo..oboao', '.oaobooboao.',
        '.oaoobbooao.', '..oaaooaao..', '...ooacoo...', '.....oo.....'
      ]
    },
    star_meteor: {
      pal: { o: (0xFF14110E | 0), a: (0xFF2FB8C4 | 0), b: (0xFFF2C94C | 0), c: (0xFFA6F0E0 | 0) },
      rows: [
        '........o...', '.......obo..', '......obobo.', '.....obacobo',
        '.....oababo.', '....oaaabo..', '...oaaaco...', '..oaacco....',
        '.oaacco.....', 'oaacoo......', 'aaco........', 'oao.........'
      ]
    },
    frost_lance: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9AE0 | 0), b: (0xFFBFEAFF | 0), c: (0xFF7FE0F0 | 0) },
      rows: [
        '........oo..', '.......ocbo.', '.......oabbo', '......oabaco',
        '.....oabaoo.', '....oabao...', '...oabao....', '.ooabao.....',
        'ocabao......', 'oacao.......', 'abao........', 'oao.........'
      ]
    },
    meteor_fall: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '.......ocoo.', '......ocooco', '.....ocoocoo', '....ocoocooa',
        '.....oocooao', '...ooooooao.', '..oaaaaoao..', '..oacbaoo...',
        '..oabbao....', '..oaaaao....', '...oooo.....', '............'
      ]
    },
    thunder_storm: {
      pal: { o: (0xFF14110E | 0), a: (0xFF8C70F0 | 0), b: (0xFF7FE0F0 | 0), c: (0xFFF4F1EA | 0) },
      rows: [
        '...o...o....', '..oao.oao.o.', '..oao.oaoobo', '.oao.oao.obo',
        '.oaaooaaobo.', '..oabooacbo.', '..obbooccbo.', '..obo.ocoobo',
        '.obbo.ocoobo', '.obo.occo.o.', '..o..oco....', '......o.....'
      ]
    },
    pure_talisman: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '............', '...ooooo....', '..oaaaaao...', '..oaaaaao...',
        '..oabcbao...', '..oacccao...', '..oabcbao...', '..oabbbao...',
        '..oaaaaao...', '..oaaaaao...', '...ooooo....', '............'
      ]
    },
    spirit_totem: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFFFF2B0 | 0), c: (0xFF7FE0F0 | 0) },
      rows: [
        '.....o......', '....oco.....', '...oocoo....', '..oaaaaao...',
        '..oaoboao...', '..oaoboao...', '..oabcbao...', '..oaoboao...',
        '..oaoboao...', '..oaaaaao...', '...ooooo....', '............'
      ]
    },
    immortal_palace: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFF2C94C | 0), c: (0xFFFFF2B0 | 0) },
      rows: [
        '....obbo....', '...oaaaao...', '..oaooooao..', '.oaooccooao.',
        'oaooccccooao', 'baoccccccoab', 'baoccccccoab', 'oaooccccooao',
        '.oaooccooao.', '..oaooooao..', '...oaaaao...', '....obbo....'
      ]
    }
  }
  function iconKeyOf(id) {
    var key = String(id || '')
    // 2026-12-30 Lv.1 회피(구르기·스텝) — HUD 아이콘은 기존 기동 아이콘(shadow_step)을 쓴다(raks_mobs 자바 HUD 아이콘표에 있는 키)
    if (key === 'evade_roll' || key === 'evade_step') return 'shadow_step'
    if (ICONS[key]) return key
    var base = key
    var sfx = ['_greatsword', '_longbow', '_dual', '_tome', '_fan']
    for (var si = 0; si < sfx.length; si++) {
      var sf = sfx[si]
      if (base.length > sf.length && base.substring(base.length - sf.length) === sf) { base = base.substring(0, base.length - sf.length); break }
    }
    if (ICONS[base]) return base
    try {
      var SKd = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (SKd && typeof SKd.byId === 'function') {
        var sd = SKd.byId(key)
        if (sd && sd.baseId && ICONS[String(sd.baseId)]) return String(sd.baseId)
      }
    } catch (eIcon) {}
    return ''
  }
  function drawSkillIcon(g, id, x, y) {
    var key = iconKeyOf(id)
    var ic = key ? ICONS[key] : null
    if (!ic) {
      // 아이콘 정의가 없는 스킬은 금색 다이아몬드로 대신한다
      drawDiamond(g, x + 6, y + 6, 4, C.gold)
      return
    }
    drawPix(g, ic.rows, ic.pal, x, y)
  }
  // 12×12 스킬 아이콘을 슬롯 안쪽 크기에 맞춰 — 아틀라스 텍스처 1 blit (실패 시 픽셀 fill 폴백)
  function drawSkillIconScaled(g, id, x, y, k) {
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    var key = iconKeyOf(id)
    var uv = key ? ICON_UV[key] : null
    if (uv) {
      var sz = 12 * kk
      if (blitUV(g, 'icons', x, y, sz, sz, uv[0] * 48, uv[1] * 48, 48, 48)) return
    }
    if (kk > 0.985 && kk < 1.015) { drawSkillIcon(g, id, Math.round(x), Math.round(y)); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(kk, kk, 1)
      drawSkillIcon(g, id, 0, 0)
      try { g.pose().popPose() } catch (eP3) {}
    } catch (e) { drawSkillIcon(g, id, Math.round(x), Math.round(y)) }
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 바닐라 HUD 레이어 숨김 (RRPG 차원에서만)
  // ══════════════════════════════════════════════════════════════
  function layerIdOf(name) {
    if (name === undefined || name === null) return ''
    var s = ''
    try { s = String(name) } catch (e0) { s = '' }
    if (!s || s === '[object Object]') {
      try { if (typeof name.toString === 'function') s = String(name.toString()) } catch (e1) {}
    }
    return s
  }
  var LAYER_POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiLayerEvent$Post'
  var layerShiftDepth = {}
  // 2026-12-23: 5번 울트라 미니멀 클린 — 채팅·액션바를 새 HUD 높이(설계 132×s)에 맞춰 올린다.
  //   hudTopLift/chatLiftFor/actionBarLiftFor 는 아래 4) 절의 hudPadB·HUD_H_D 식과 동일하다.
  function liftForLayer(id, sc) {
    if (id === 'minecraft:chat') return chatLiftFor(sc)
    if (id === 'minecraft:overlay_message') return actionBarLiftFor(sc)
    return 0
  }
  function onLayerPre(event) {
    if (typeof JavaHud !== 'undefined' && JavaHud) return // 자바 HUD 가 레이어 숨김/올리기 담당
    try {
      if (!isRrpgClient()) return
      var id = layerIdOf(event.getName ? event.getName() : (event.name !== undefined ? event.name : null))
      // 2026-12-25 바닐라 핫바 모드 ON — 하단 1~9 바닐라 핫바 레이어만 숨김 해제(다른 레이어는 그대로 숨김)
      if (id === 'minecraft:hotbar' && vanillaHotbarMode()) return
      if (HIDE_LAYERS[id]) {
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
        return
      }
      if (id === 'minecraft:chat' || id === 'minecraft:overlay_message') {
        var g = evGui(event)
        if (!g) return
        var sz = screenSize(g)
        var sc = hudScaleFor(sz.w, sz.h)
        var lift = liftForLayer(id, sc)
        if (lift > 0) {
          try {
            g.pose().pushPose()
            g.pose().translate(0, -lift, 0)
            layerShiftDepth[id] = (layerShiftDepth[id] || 0) + 1
          } catch (eChat) {}
        }
      }
    } catch (e) { logOnce('layer', e) }
  }
  function onLayerPost(event) {
    if (typeof JavaHud !== 'undefined' && JavaHud) return
    try {
      var id = layerIdOf(event.getName ? event.getName() : (event.name !== undefined ? event.name : null))
      var d = layerShiftDepth[id] || 0
      if (d <= 0) return
      var g = evGui(event)
      if (g) { try { g.pose().popPose() } catch (ePop) {} }
      layerShiftDepth[id] = d - 1
      if (layerShiftDepth[id] < 0) layerShiftDepth[id] = 0
    } catch (e) { logOnce('layerpost', e) }
  }
  function registerLayerHide() {
    try {
      NativeEvents.onEvent('LOWEST', LAYER_EVENT, function (event) { onLayerPre(event) })
      try { NativeEvents.onEvent('LOWEST', LAYER_POST_EVENT, function (event) { onLayerPost(event) }) } catch (ePost) { logOnce('layerPostReg', ePost) }
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(LAYER_EVENT, function (event) { onLayerPre(event) })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiLayerEvent$Pre 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerLayerHide()

  // ══════════════════════════════════════════════════════════════
  // 4) HUD 그리기 — 5번 · 울트라 미니멀 클린 (FF14풍 · 노 프레임 · 최고 개방감)
  //    하단 정중앙 납작 2단 (설계 단위 560×132)
  //      위 줄  : 떠 있는 스킬 5칸(아이콘 타일 + 드롭 섀도우 + 키캡 글자 · 무기 트리 뱃지 없음)
  //      아래 줄: Lv.(보석/크리스탈 아이콘 없음 — 텍스트만 세로 정중앙) + 얇은 직선 HP/MP/EXP 바
  //               + [1] HP · [2] MP 전용 포션 2칸 (프레임 선 없이 떠 있는 플라스크)
  // ══════════════════════════════════════════════════════════════
  // ── 설계 단위 상수 (모두 hud5.py 시안과 1:1) ─────────────────────
  var PADX_D = 4
  var PADB_D = 3
  var HUD_W_D = 560
  var HUD_H_D = 132
  var SCALE_K = 0.44        // (w/480)×0.44 — 1080p GUI 2/3/4 모두 같은 물리 크기
  // 2026-12-24 형락님: "배고픔바 지우면서 스킬바 약간더 내려줘" + "크기좀 줄여주고"
  //   · 스킬 슬롯 46 → 38 설계 단위 (약 83%) · 간격 7 → 5 · 아이콘 34 → 28 · 타일 텍스처 58 → 52 (타일 38 + 그림자 여백 7×2)
  //   · 슬롯 상단 SLOT_TOP_D 18 → 23.5 · 키캡 글자 윗선 45.3 → 37.2 (슬롯 38 바로 아래)
  //   · 키캡 글자 바닥이 HP/MP 라벨 윗선(y0+77.7s)과 [1] 포션 상단(y0+76s) 위 3~6px 에 밀착 (480·640·960 모두)
  //     480×270: 타일 17px · sy y0+10(221) · 키캡 글자 바닥 241.1 · HP 라벨 윗선 245 → 3.9px
  //     640×360: 타일 22px · sy y0+14(295) · 키캡 글자 바닥 322.5 · HP 라벨 윗선 327 → 4.5px
  //     960×540: 타일 33px · sy y0+21(442) · 키캡 글자 바닥 483.3 · HP 라벨 윗선 489 → 5.7px
  var SLOT_D = 38           // 스킬 슬롯 한 칸(설계 단위)
  var SLOT_GAP_D = 5
  var SLOT_ICON_D = 28      // 타일 안쪽 스킬 아이콘(설계 단위) — 12×12 아틀라스 1 blit
  var SLOT_TOP_D = 23.5
  var SLOT_PAD_D = 7        // 스킬 타일 그림자 여백 (drawSkillSlot 의 pad 와 같음)
  var SLOT_TEX_D = SLOT_D + SLOT_PAD_D * 2   // 52 — v5_skill_tile.png 설계 크기 (타일 38 + 여백 7×2)
  var HUD_TOP_D = SLOT_TOP_D - SLOT_PAD_D   // 16.5 — HUD 맨 윗줄(스킬 타일 그림자 상단)까지의 높이 (y0 기준)
  var KEY_TEXT_DY_D = 37.2  // 키캡 글자 윗선 — 슬롯 상단 기준 (슬롯 바로 아래)
  var LEVEL_CX_D = 28
  var LEVEL_CY_D = 104
  var BAR_X_D = 64
  var BAR_W_D = 362
  var POT1_X_D = 448
  var POT2_X_D = 508
  var POT_W_D = 52
  var POT_Y_D = 76
  // 2026-12-24 회피기 쿨타임 아이콘 1칸 — 포션 [2] MP 바로 위 · MP 포션 열 가운데 정렬 (설계 단위)
  //   형락님: "구르기 모양은 지우고 스탭모양 하나만 두자" · "가운데말고 마나포션 위에다가" · "글씨는 적지마"
  //   아이콘 34 (480×270 15px · 640×360 20px · 960×540 30px) · y0+25 .. y0+59 (스킬 타일 줄과 같은 높이)
  //   글씨 라벨 없음 — 남은 초(0.1)만 아이콘 하단 안쪽에 표시 · 포션 [2] 라벨 윗선 y0+80.4 → 21.4 설계 여유
  var DODGE_ICON_D = 34
  var DODGE_TOP_D = 25
  var DODGE_FLASH_MS = 280
  var DODGE_TEX_PX = 64
  var SHADOW_X_D = -6
  var SHADOW_Y_D = 68
  var SHADOW_W_D = 572
  var SHADOW_H_D = 66

  // 바닥 여백(논리 px) — drawHud · RpgMageCast · 채팅/액션바 lift 가 같은 식을 쓴다
  function hudPadB(s) { return Math.max(1, Math.round(PADB_D * s)) }
  // 화면 바닥부터 HUD 맨 윗줄(스킬 타일 그림자 상단)까지의 높이
  //   y0 = h − padB − round(HUD_H_D·s) · 그림자 상단 = y0 + round(HUD_TOP_D·s)
  function hudTopLift(s) { return hudPadB(s) + Math.round(HUD_H_D * s) - Math.round(HUD_TOP_D * s) + vanillaHotbarLift() }
  // 바닐라 채팅 최하단(y = h - 40 + 8)이 HUD 위에서 끝나도록 HUD 높이 + 여유(10~12)
  function chatLiftFor(s) { return hudTopLift(s) + Math.max(10, Math.round(12 * s)) }
  // 바닐라 액션바(overlay_message) 텍스트 하단(y = h - 63)이 HUD 상단 + 6px 위에서 끝나게
  function actionBarLiftFor(s) { var need = hudTopLift(s) + 6 - 63; return need > 0 ? need : 0 }

  // GUI 폭에 따른 비례 배율 — 1080p GUI 2(960) · 3(640) · 4(480) 모두 같은 물리 크기.
  //   HUD 가 화면 좌우·상단 안에 들어오게 상한을 건다.
  function hudScaleFor(w, h) {
    var s = (w / 480) * SCALE_K
    var fitW = (w - 8) / HUD_W_D
    if (s > fitW) s = fitW
    var fitH = (h * 0.56) / HUD_H_D
    if (s > fitH) s = fitH
    if (s > 3.0) s = 3.0
    if (s < 0.12) s = 0.12
    return s
  }

  // ── 5번 울트라 미니멀 클린 팔레트 ────────────────────────────────
  var V5 = {
    white: (0xFFFFFFFF | 0),
    lvLabel: (0xFFC4CEDC | 0),
    hpLabel: (0xFFFFCEC8 | 0),
    mpLabel: (0xFFB8DEFF | 0),
    expText: (0xFFD4D6DE | 0),
    pctText: (0xFFF4E6BE | 0),
    hpHi: (0xFFEE625E | 0),
    hpLo: (0xFFC83C42 | 0),
    hpLowHi: (0xFFFFA46B | 0),
    hpLowLo: (0xFFE2583C | 0),
    mpHi: (0xFF569EEE | 0),
    mpLo: (0xFF3A76CC | 0),
    mpLowHi: (0xFFB49AE0 | 0),
    mpLowLo: (0xFF7B5BA6 | 0),
    xpHi: (0xFFF0DEA4 | 0),
    xpLo: (0xFFCCB26C | 0),
    track: (0x18FFFFFF | 0),
    absorbHi: (0xFFFBE58A | 0),
    absorbMain: (0xFFE8C34A | 0),
    potKey: (0xFFE4E8F0 | 0),
    potHp: (0xFFFFA0A0 | 0),
    potMp: (0xFF96C8FF | 0),
    count: (0xFFFFFFFF | 0),
    countDim: (0xFF6E685E | 0),
    keyHi: (0xFFF8F9FC | 0),
    keyLocked: (0xFFAAB0BA | 0),
    lockTxt: (0xFFE8ECF2 | 0),
    cdTxt: (0xFFFFFFFF | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    manaTxt: (0xFF9CC8FF | 0),
    tileFallback: (0xFF1A1E28 | 0)
  }

  // 설계 단위 글자 크기(sizeD) → pose 배율(8px 폰트 기준). top = 글자 윗선(논리 px).
  function v5Text(g, font, text, x, top, sizeD, s, color, shadow, align, maxW) {
    var k = (sizeD / 8) * s
    return drawScaledAt(g, font, text, x, top, color, shadow, k, align, maxW)
  }

  // ── 공용 연동 도우미 — 포션 개수/쿨타임(RpgPotion.cli) · 단축키 라벨(SkillTabCore) · 프라이밍 · 직업 자세 ──
  function numSafe(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function potionCli() {
    var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
    if (!P || !P.cli) return null
    return P.cli
  }
  var potionSnap = null
  function refreshPotionSnap() {
    var cli = potionCli()
    var cnt = { hp: 0, mp: 0 }
    var healRem = 0, healCd = 12000, manaRem = 0, manaCd = 12000
    var c0 = null, ps = null
    if (cli) {
      try { if (typeof cli.counts === 'function') { c0 = cli.counts(); if (c0) cnt = c0 } } catch (e1) {}
      try {
        if (typeof cli.potionState === 'function') {
          ps = cli.potionState()
          if (ps) {
            healRem = numSafe(ps.healRem, 0)
            healCd = numSafe(ps.healCd, 12000)
            manaRem = numSafe(ps.manaRem, 0)
            manaCd = numSafe(ps.manaCd, 12000)
          }
        }
      } catch (e2) {}
    }
    potionSnap = {
      hp: numSafe(cnt.hp, 0), mp: numSafe(cnt.mp, 0),
      healRem: healRem, healCd: healCd, manaRem: manaRem, manaCd: manaCd
    }
  }
  function drawPotionCell(g, font, x, y, w, h, s, keyTxt, kind, count, rem, cd, now) {
    var isHp = kind === 'hp'
    var inset = Math.max(2, Math.round(3 * s))
    // 미리 구운 포션 칸(철제 프레임 + 안쪽 면 + 플라스크) 1 blit — 없으면 기존 fill 폴백
    if (!blitFull(g, isHp ? 'potionHp' : 'potionMp', x, y, w, h)) {
      drawIronFrame(g, x, y, w, h, s)
      fillChamfer(g, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(1, Math.round(2 * s)), isHp ? (0xFF1B1012 | 0) : (0xFF0F1622 | 0))
      var fk = 0.9 * s
      var fw = 6 * fk
      drawPixScaled(g, PIX_FLASK, isHp ? PAL_FLASK_HP : PAL_FLASK_MP, x + Math.round((w - fw) / 2), y + Math.round(3 * s), fk)
    }
    var dim = !(count > 0)
    // 개수 (×N) — 아이콘 아래
    var cntK = 0.58 * s
    drawScaledAt(g, font, '×' + Math.max(0, Math.floor(count)), x + w / 2, y + Math.round(11 * s), dim ? C.greyDk : C.cream, true, cntK, 'c', w - Math.round(4 * s))
    // 쿨타임 덮개 · 남은 초 · 바닥 진행 게이지
    if (rem > 0) {
      fillRect(g, x + inset, y + inset, w - inset * 2, h - inset * 2, (0xAA0B0A09 | 0))
      var frac = cd > 0 ? clamp01(rem / cd) : 0
      var secTxt = (Math.ceil(rem / 100) / 10).toFixed(1)
      var secK = 0.58 * s
      drawScaledAt(g, font, secTxt, x + w / 2, y + Math.round((h - 8 * secK) / 2), C.goldHi, true, secK, 'c', w - Math.round(6 * s))
      var barH = Math.max(1, Math.round(2 * s))
      var barY = y + h - inset - barH
      var barW = w - inset * 2
      fillRect(g, x + inset, barY, barW, barH, (0xE60E0D0B | 0))
      var pw = Math.round(barW * (1 - frac))
      if (pw > 0) fillRect(g, x + inset, barY, pw, barH, C.gold)
    }
    // 단축키 명판 [1]/[2] — 칸 위쪽 가장자리에 겹쳐 단다 (2겹 사각 명판 = fill 2회)
    var kk = 0.5 * s
    var kt = '[' + keyTxt + ']'
    var kh = Math.round(7 * s)
    var kw = Math.round(strWidth(font, kt) * kk) + Math.round(5 * s)
    if (kw < Math.round(11 * s)) kw = Math.round(11 * s)
    var kx = Math.round(x + w / 2 - kw / 2)
    var ky = y - Math.round(4 * s)
    fillRect(g, kx, ky, kw, kh, C.bronze)
    fillRect(g, kx + 1, ky + 1, kw - 2, kh - 2, (0xFF211810 | 0))
    drawScaledAt(g, font, kt, kx + kw / 2, ky + Math.round((kh - 8 * kk) / 2), C.cream, true, kk, 'c', kw - Math.round(2 * s))
  }
  // ── 회피기(스텝·구르기 공유) 쿨타임 아이콘 1칸 — 포션 [2] MP 바로 위 ─────────
  //   · 상태는 읽기 전용 — RpgSkill.combatMotionClient.getDodgeCooldown(now) (RpgCombatMotion_Client_v1 · 로직/밸런스 변경 0)
  //     스텝/구르기는 공유 쿨타임(스텝 1000ms · 구르기 1400ms · 도적 +20% → 833 / 1167ms)이라 이 한 칸이 그 진행도로 찬다.
  //   · 사람 실루엣 자체가 마스크 — 어두운 빈 실루엣(_dim) 위에 밝은 실루엣 PNG 의 아랫부분만 잘라(부분 UV blit)
  //     아래→위로 채운다(진행도 0→1). 준비 완료면 밝은 실루엣 100% + 쿨 종료 순간 1회 은은한 밝기 플래시.
  //   · 글씨 라벨(스텝/Alt) 없음 — 남은 초(0.1)만 아이콘 하단 안쪽에 작게 표시한다(실루엣 시선 방해 최소).
  var dodgeFlashUntil = 0
  var dodgeWasActive = false
  var dodgeLastStartedAt = 0
  var dodgeCdSnap = null
  function dodgeCdApi() {
    var SK = S
    if (!SK) { try { SK = (typeof global !== 'undefined' && global) ? global.RpgSkill : null } catch (e0) { SK = null } }
    if (!SK) return null
    var api = null
    try { api = SK.combatMotionClient } catch (e1) { api = null }
    if (!api) return null
    return (typeof api.getDodgeCooldown === 'function') ? api : null
  }
  function refreshDodgeSnap(now) {
    var api = dodgeCdApi()
    var cd = null
    if (api) { try { cd = api.getDodgeCooldown(now) } catch (e0) { cd = null } }
    var active = !!(cd && cd.active)
    if (active) {
      dodgeWasActive = true
      dodgeLastStartedAt = Number(cd.startedAt) || 0
    } else if (dodgeWasActive) {
      dodgeWasActive = false
      // 차원 이동·로그아웃으로 상태가 비운 것(startedAt 0)은 쿨 종료 플래시가 아니다
      if (cd && Number(cd.startedAt) > 0 && Number(cd.startedAt) === dodgeLastStartedAt) dodgeFlashUntil = now + DODGE_FLASH_MS
    }
    dodgeCdSnap = cd || { active: false, kind: '', startedAt: 0, cdMs: 0, remainMs: 0, remainSec: 0, progress: 1, stepReady: true, rollReady: true, upgradeOpen: false }
  }
  function drawDodgeIcon(g, font, cx, topY, s, texLight, texDim, cooling, progress, remainMs, flashA) {
    var size = Math.max(4, Math.round(DODGE_ICON_D * s))
    var x = Math.round(cx - size / 2)
    var y = Math.round(topY)
    var rad0 = Math.max(1, Math.round(7.3 * s))    // 텍스처 타일 모서리 반지름(64px 중 13px)과 일치 — 플래시 오버레이용
    var inset = Math.max(1, Math.round(3 * s))
    // 1) 배경 레이어 — 어두운 빈 실루엣 타일
    var hasDim = blitFull(g, texDim, x, y, size, size)
    if (!hasDim) fillChamfer(g, x, y, size, size, rad0, V5.tileFallback)
    var cutPx = Math.round(DODGE_TEX_PX * clamp01(progress))
    if (cutPx < 0) cutPx = 0
    if (cutPx > DODGE_TEX_PX) cutPx = DODGE_TEX_PX
    if (!cooling) {
      // 2a) 준비 완료 — 실루엣 전체가 밝은 색으로 꽉 참
      if (!blitFull(g, texLight, x, y, size, size) && !hasDim) fillChamfer(g, x + inset, y + inset, size - inset * 2, size - inset * 2, Math.max(1, rad0 - inset), (0xFFE6F2FA | 0))
    } else {
      // 2b) 쿨 중 — 밝은 실루엣의 아랫부분(진행도)만 잘라 아래→위로 채움 (부분 UV blit, scissor 불필요)
      var destH = Math.round(cutPx * size / DODGE_TEX_PX)
      if (cutPx >= 1 && destH >= 1) {
        var cutY = y + size - destH
        if (!blitUV(g, texLight, x, cutY, size, destH, 0, DODGE_TEX_PX - cutPx, DODGE_TEX_PX, cutPx) && !hasDim) {
          fillRect(g, x + inset, cutY, size - inset * 2, Math.max(1, destH - inset), (0xFFB8DCF2 | 0))
        }
      }
    }
    // 3) 쿨 종료 순간 1회 은은한 밝기 플래시
    if (flashA > 0) fillChamfer(g, x, y, size, size, rad0, withAlpha(0xFFFFFF, flashA))
    // 4) 남은 초 — 아이콘 하단 안쪽에 작고 또렷하게 (글씨 라벨 없음)
    if (cooling) {
      var secTxt = (Math.ceil(remainMs / 100) / 10).toFixed(1)
      v5Text(g, font, secTxt, cx, y + size - Math.round(7.1 * s), 6.6, s, V5.goldHi, true, 'c', size - Math.round(2 * s))
    }
  }
  function drawDodgeCooldown(g, font, x0, y0, s, now) {
    // 2026-12-25 — 자체 회피기(RpgCombatMotion) 제거: combatMotionClient 가 없으면 회피 아이콘을 그리지 않는다
    //   (RRPG 회피는 Epic Fight 회피기(왼쪽 Alt)가 담당 — RpgEpicMode_Server 가 Battle 모드에서만 켠다)
    if (!dodgeCdApi()) return
    refreshDodgeSnap(now)
    var cd = dodgeCdSnap
    if (!cd) return
    var top = y0 + Math.round(DODGE_TOP_D * s)
    // [2] MP 마나포션 열 가운데 정렬 (POT2_X_D 508 + POT_W_D/2 26 = 534)
    var cx = x0 + Math.round((POT2_X_D + POT_W_D / 2) * s)
    var cooling = !!cd.active
    var prog = clamp01(cd.progress)
    var remain = Math.max(0, cd.remainMs)
    var flashLeft = dodgeFlashUntil - now
    var flashA = flashLeft > 0 ? Math.round(92 * clamp01(flashLeft / DODGE_FLASH_MS)) : 0
    drawDodgeIcon(g, font, cx, top, s, 'dodgeStep', 'dodgeStepDim', cooling, prog, remain, flashA)
  }
  function drawPotionCells(g, font, x, y, w, h, s, now) {
    var p = potionSnap
    if (!p) { refreshPotionSnap(); p = potionSnap }
    var gap = Math.round(POT_GAP * s)
    drawPotionCell(g, font, x, y, w, h, s, '1', 'hp', p.hp, p.healRem, p.healCd, now)
    drawPotionCell(g, font, x + w + gap, y, w, h, s, '2', 'mp', p.mp, p.manaRem, p.manaCd, now)
  }

  // ── 하단 중앙 통합 클러스터 (본체 철제 프레임 + 크리스탈 · HP/MP · EXP) — 2026-12-23 납작 104×34 ──
  function drawLeftCluster(g, font, lx, ly, lw, lh, s, now, hp, maxHp, absorb, st) {
    if (!blitFull(g, 'frame', lx, ly, lw, lh)) drawIronFrame(g, lx, ly, lw, lh, s)
    var pad = Math.max(2, Math.round(3 * s))
    var ix = lx + pad, iy = ly + pad
    var iw = lw - pad * 2, ih = lh - pad * 2
    var emW = Math.round(16 * s)
    drawCrystalEmblem(g, font, ix, iy, emW, ih, s, st.level, now)
    var bx = ix + emW + Math.round(2 * s)
    var bw = ix + iw - bx
    // 세로 배치 (설계 단위 · 납작 슬림 · 안쪽 높이 28): HP 0~9 · MP 10~19 · EXP글자 20~25 · EXP칸 25~28
    // 사선 기울기(skew)만큼 오른쪽 폭을 비워 두어 게이지 윗변이 프레임 안쪽을 벗어나지 않게 한다
    var hpW = bw - Math.round(5 * s)
    var mpW = bw - Math.round(4 * s)
    var expW = bw - Math.round(4 * s)
    drawHpGauge(g, font, bx, iy, hpW, Math.max(6, Math.round(9 * s)), s, hp, maxHp, absorb, now)
    drawMpGauge(g, font, bx, iy + Math.round(10 * s), mpW, Math.max(6, Math.round(9 * s)), s, st.mana, st.manaMax, now)
    drawExpRow(g, font, bx, iy + Math.round(20 * s), iy + Math.round(25 * s), expW, s, st)
  }

  // ── 스킬 단축키 라벨 — SkillTabCore(startup_scripts/SkillTab_Shared_v1.js) 조회 ──

  function compactKeyLabel(label) {
    var s = String(label || '')
    if (!s) return ''
    if (s === '마우스 왼쪽') return 'M1'
    if (s === '마우스 오른쪽') return 'M2'
    if (s === '마우스 가운데') return 'M3'
    if (s === '마우스 4') return 'M4'
    if (s === '마우스 5') return 'M5'
    if (s.indexOf('마우스 ') === 0) return 'M' + s.substring(4)
    if (s === '스페이스') return 'SPC'
    if (s === 'L-Shift') return 'LSh'
    if (s === 'R-Shift') return 'RSh'
    if (s === 'L-Ctrl') return 'LCt'
    if (s === 'R-Ctrl') return 'RCt'
    if (s === 'L-Alt') return 'LAl'
    if (s === 'R-Alt') return 'RAl'
    if (s === 'Backspace') return 'BSp'
    if (s === 'PageUp') return 'PgU'
    if (s === 'PageDown') return 'PgD'
    if (s === 'CapsLock') return 'Cap'
    if (s === 'Delete') return 'Del'
    if (s === 'Insert') return 'Ins'
    if (s === 'Enter') return 'Ent'
    if (s.length > 4) return s.substring(0, 4)
    return s
  }
  function keycapLabelOf(skillId) {
    var T = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
    if (!T || typeof T.bindingOfSkill !== 'function') return ''
    var b = null
    try { b = T.bindingOfSkill(skillId) } catch (e0) { b = null }
    if (!b) return ''
    return compactKeyLabel(b.keyLabel)
  }
  // 2026-12-22 법사 스킬 선택(프라이밍) 상태 — RpgMageCast_Client 가 채우는 MC.cli.primedSkillOf() 를 읽는다.
  function primedSkillOf() {
    var M = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
    if (!M || !M.cli || typeof M.cli.primedSkillOf !== 'function') return null
    var v = null
    try { v = M.cli.primedSkillOf() } catch (e0) { v = null }
    return v || null
  }
  // 도적 현재 자세(단도/쌍도) — RpgRogueStyle_Shared_v1.js 단일 출처
  function rogueStyleNow() {
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.styleOfPlayer === 'function') {
      try { return String(RS.styleOfPlayer(mc ? mc.player : null) || 'single') } catch (e0) {}
    }
    return 'single'
  }
  // 전사 현재 자세(검방/대검) — RpgWarriorStyle_Shared_v1.js 단일 출처
  function warriorStyleNow() {
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.styleOfPlayer === 'function') {
      try { return String(WS.styleOfPlayer(mc ? mc.player : null) || 'shield') } catch (eW0) {}
    }
    return 'shield'
  }
  // 궁수 현재 활 자세(단궁/장궁) — RpgArcherStyle_Shared_v1.js 단일 출처
  function archerStyleNow() {
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.styleOfPlayer === 'function') {
      try { return String(AS.styleOfPlayer(mc ? mc.player : null) || 'longbow') } catch (eA0) {}
    }
    return 'longbow'
  }
  // 법사 현재 자세(지팡이/마도서) — RpgMageStyle_Shared_v1.js 단일 출처
  function mageStyleNow() {
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.styleOfPlayer === 'function') {
      try { return String(MS.styleOfPlayer(mc ? mc.player : null) || 'staff') } catch (eM0) {}
    }
    return 'staff'
  }
  // 현재 무기 트리 강조색 — 스킬 슬롯 림 색에만 쓰고 트리 뱃지 탭은 2026-12-23 제거
  // 전직 8종 이름 (2026-12-24) — 수호기사/광전사 · 암살자/쌍검사 · 레인저/저격수 · 원소술사/성직자
  function skillTreeOf(jobNow, rStyle, wStyle, aStyle, mStyle) {
    if (jobNow === 'rogue') return { tag: (rStyle === 'dual') ? '쌍검사' : '암살자', accent: (rStyle === 'dual') ? (0xFFE58AFF | 0) : (0xFFE5484D | 0) }
    if (jobNow === 'warrior') return { tag: (wStyle === 'greatsword') ? '광전사' : '수호기사', accent: (wStyle === 'greatsword') ? (0xFFFF8C42 | 0) : (0xFFE7C96B | 0) }
    if (jobNow === 'archer') return { tag: (aStyle === 'shortbow') ? '레인저' : '저격수', accent: (aStyle === 'shortbow') ? (0xFF78F5C4 | 0) : (0xFF24BAD0 | 0) }
    if (jobNow === 'mage') return { tag: (mStyle === 'tome') ? '성직자' : '원소술사', accent: (mStyle === 'tome') ? (0xFFC29BFF | 0) : (0xFFFFB454 | 0) }
    return null
  }

  // ── 우하단 스킬 슬롯 1칸 ────────────────────────────────────────


  // ── 얇은 직선 바 (트랙 1 · 채움 2단 그라데이션 · 선두 밝은 선 1) ──────
  function drawV5Bar(g, x, y, w, h, ratio, cTop, cBot, trackCol) {
    var r = clamp01(ratio)
    if (w < 2 || h < 1) return 0
    fillRect(g, x, y, w, h, trackCol)
    var fw = Math.round(w * r)
    if (fw > 0) {
      var hTop = Math.round(h * 0.45)
      if (hTop < 1) hTop = 1
      if (hTop > h) hTop = h
      fillRect(g, x, y, fw, hTop, cTop)
      if (h - hTop > 0) fillRect(g, x, y + hTop, fw, h - hTop, cBot)
      fillRect(g, x + fw - 1, y, 1, h, withAlpha(0xFFFFFF, 190))
    }
    return fw
  }

  // 하단 줄 체력 게이지 — 산뜻한 로즈/레드 · 흡수 금색 이어붙임 · 피격 섬광 · 저체력 맥박
  var lastHp = -1
  var hitFlashUntil = 0
  function drawV5Hp(g, font, x, yBar, w, h, s, y0, hp, maxHp, absorb, now) {
    var ratio = clamp01(maxHp > 0 ? hp / maxHp : 0)
    var low = ratio <= 0.3
    var flashA = hitFlashUntil > now ? (hitFlashUntil - now) / 380 : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var cTop = low ? V5.hpLowHi : V5.hpHi
    var cBot = low ? V5.hpLowLo : V5.hpLo
    var trackCol = low ? withAlpha(0xFFE2583C, 30) : V5.track
    var fw = drawV5Bar(g, x, yBar, w, h, ratio, cTop, cBot, trackCol)
    // 흡수 — 체력 오른쪽에 금색으로 이어 붙인다
    if (absorb >= 0.5 && maxHp > 0) {
      var absF = absorb / maxHp
      var room = 1 - ratio
      if (absF > room) absF = room
      if (absF > 0) {
        var aw = Math.round(w * absF)
        var ah = Math.round(h * 0.45)
        if (ah < 1) ah = 1
        if (ah > h) ah = h
        if (aw > 0) {
          fillRect(g, x + fw, yBar, aw, ah, V5.absorbHi)
          if (h - ah > 0) fillRect(g, x + fw, yBar + ah, aw, h - ah, V5.absorbMain)
        }
      }
    }
    // 저체력 — 붉은 맥박 테두리
    if (low) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 140)
      var pcol = withAlpha(0xFFE2583C, Math.round(110 + 120 * pulse))
      fillRect(g, x - 1, yBar - 1, w + 2, 1, pcol)
      fillRect(g, x - 1, yBar + h, w + 2, 1, pcol)
      fillRect(g, x - 1, yBar, 1, h, pcol)
      fillRect(g, x + w, yBar, 1, h, pcol)
    }
    // 피격 — 흰 섬광 + 밝은 테두리
    if (flashA > 0) {
      fillRect(g, x, yBar, w, h, withAlpha(0xFFFFFF, Math.round(flashA * 120)))
      var ec = withAlpha(0xFFFFD9C8, Math.round(flashA * 235))
      fillRect(g, x, yBar, w, 1, ec)
      fillRect(g, x, yBar + h - 1, w, 1, ec)
    }
    // 라벨 · 수치 (바 위쪽 — 라벨 왼쪽 · 수치 오른쪽 정렬)
    var labTop = y0 + Math.round((81.5 - 3.8) * s)
    var valTop = y0 + Math.round((81.5 - 4.3) * s)
    var labW = v5Text(g, font, 'HP', x, labTop, 7.6, s, V5.hpLabel, true, 'l', 0)
    var valTxt = Math.max(0, Math.ceil(hp)) + ' / ' + Math.max(1, Math.ceil(maxHp))
    var maxV = w - labW - Math.round(6 * s)
    if (maxV < 8) maxV = 8
    var vw = v5Text(g, font, valTxt, x + w, valTop, 8.6, s, V5.white, true, 'r', maxV)
    if (absorb >= 0.5) {
      var absTxt = '+' + Math.ceil(absorb)
      var maxA = w - labW - vw - Math.round(8 * s)
      if (maxA > 6) v5Text(g, font, absTxt, x + w - vw - Math.round(3 * s), valTop, 8.6, s, V5.goldHi, true, 'r', maxA)
    }
  }

  // 하단 줄 마나 게이지 — 맑은 블루 · 저마나 보라 · 사용 직후 파란 번쩍임
  var lastMana = -1
  var manaFlashUntil = 0
  function drawV5Mp(g, font, x, yBar, w, h, s, y0, mana, manaMax, now) {
    var ratio = clamp01(manaMax > 0 ? mana / manaMax : 0)
    var low = manaMax > 0 && ratio <= 0.2
    var cTop = low ? V5.mpLowHi : V5.mpHi
    var cBot = low ? V5.mpLowLo : V5.mpLo
    drawV5Bar(g, x, yBar, w, h, ratio, cTop, cBot, low ? withAlpha(0xFF7B5BA6, 34) : V5.track)
    var flashA = manaFlashUntil > now ? (manaFlashUntil - now) / 320 : 0
    if (flashA > 0) {
      if (flashA > 1) flashA = 1
      var fc = withAlpha(0xFF9CD0FF, Math.round(flashA * 200))
      fillRect(g, x, yBar, w, 1, fc)
      fillRect(g, x, yBar + h - 1, w, 1, fc)
    }
    var labTop = y0 + Math.round((99.6 - 3.1) * s)
    var valTop = y0 + Math.round((99.6 - 4.3) * s)
    var labW = v5Text(g, font, 'MP', x, labTop, 7.6, s, V5.mpLabel, true, 'l', 0)
    var valTxt = Math.floor(Math.max(0, mana)) + ' / ' + Math.max(0, Math.floor(manaMax))
    var maxV = w - labW - Math.round(6 * s)
    if (maxV < 8) maxV = 8
    v5Text(g, font, valTxt, x + w, valTop, 8.6, s, V5.white, true, 'r', maxV)
  }

  // 하단 줄 EXP — 얇은 골드/화이트 하단 띠 + 'EXP 현재 / 필요' · '%' (만렙 MAX)
  function drawV5Exp(g, font, x, s, y0, w, st) {
    var ratio = st.maxed ? 1 : clamp01(st.need > 0 ? st.exp / st.need : 0)
    var txtTop = y0 + Math.round((117.6 - 3.55) * s)
    var coreTxt = st.maxed ? 'EXP MAX' : ('EXP ' + st.exp + ' / ' + st.need)
    var pctTxt = st.maxed ? 'MAX' : (Math.round(ratio * 100) + '%')
    var pctK = (7.9 / 8) * s
    var pctW = strWidth(font, pctTxt) * pctK
    var maxCore = w - pctW - Math.round(8 * s)
    if (maxCore < 10) maxCore = 10
    v5Text(g, font, coreTxt, x, txtTop, 7.1, s, V5.expText, true, 'l', maxCore)
    v5Text(g, font, pctTxt, x + w, txtTop, 7.9, s, V5.pctText, true, 'r', 0)
    var barY = y0 + Math.round(123.6 * s)
    var barH = Math.max(1, Math.round(3.5 * s))
    drawV5Bar(g, x, barY, w, barH, ratio, V5.xpHi, V5.xpLo, withAlpha(0xFFFFFF, 22))
    if (st.maxed) fillRect(g, x, barY, w, 1, withAlpha(0xFFFFF2B0, 220))
  }

  // 하단 줄 레벨 — 크리스탈/보석 아이콘 완전 삭제. Lv.(작게) + 숫자(크고 볼드) 텍스트만 세로 정중앙
  //   1 / 20 / 100 모두 열 폭(44 설계 단위) 안에 자동 축소 · 잘림 0 · 가로/세로 중앙 정렬
  function drawV5Level(g, font, x0, y0, s, level) {
    var cx = x0 + Math.round(LEVEL_CX_D * s)
    var cy = y0 + Math.round(LEVEL_CY_D * s)
    var lvTxt = 'Lv.'
    var numTxt = String(level)
    var maxW = Math.max(6, Math.round(44 * s))
    var kLv = (7.8 / 8) * s
    var kNum = (20 / 8) * s
    var wLv = strWidth(font, lvTxt) * kLv
    if (wLv > maxW && wLv > 0) kLv = kLv * (maxW / wLv)
    var wNum = strWidth(font, numTxt) * kNum
    if (wNum > maxW && wNum > 0) kNum = kNum * (maxW / wNum)
    var hLv = 8 * kLv
    var hNum = 8 * kNum
    var gapY = Math.max(1, Math.round(2 * s))
    var blockH = hLv + gapY + hNum
    var top = Math.round(cy - blockH / 2)
    drawScaledAt(g, font, lvTxt, cx, top, V5.lvLabel, true, kLv, 'c', maxW)
    drawScaledAt(g, font, numTxt, cx, Math.round(top + hLv + gapY), V5.white, true, kNum, 'c', maxW)
  }

  // ── 위 줄 스킬 슬롯 1칸 — 판/테두리 없이 떠 있는 아이콘 + 드롭 섀도우 ──────
  //    상태: 준비(아이콘만) / 쿨타임(덮개+남은 초+하단 진행 게이지) / 잠금(자물쇠+Lv.N) /
  //          마나 부족(푸른 덮개+'마나 부족') / 발동 직후 금빛 섬광 / 법사 프라이밍 황금 발광
  function drawSkillSlot(g, font, x, y, ss, s, sk, rem, total, locked, noMana, ready, now, isPrimed, accent) {
    // 1) 그림자 + 아이콘 타일 (텍스처 1 blit · 52×52 설계 단위 = 타일 38 + 여백 7)
    var pad = Math.round(SLOT_PAD_D * s)
    var blitSz = Math.round(SLOT_TEX_D * s)
    if (!blitFull(g, 'skillTile', x - pad, y - pad, blitSz, blitSz)) {
      fillRect(g, x + pad, y + Math.round(2 * s), ss, ss, withAlpha(0x000000, 80))
      fillChamfer(g, x, y, ss, ss, Math.max(1, Math.round(8 * s)), V5.tileFallback)
    }
    // 2) 스킬 아이콘 — 타일 안쪽 28 설계 단위 (12×12 아틀라스 1 blit · 실패 시 픽셀 폴백)
    var gsz = Math.round(SLOT_ICON_D * s)
    if (gsz < 4) gsz = 4
    var gx = x + Math.round((SLOT_D - SLOT_ICON_D) * 0.5 * s)
    var gy = y + Math.round((SLOT_D - SLOT_ICON_D) * 0.5 * s)
    drawSkillIconScaled(g, sk.id, gx, gy, gsz / 12)
    // 3) 상태 표시
    var flashA = (flashUntil[sk.id] || 0) > now ? ((flashUntil[sk.id] - now) / 350) : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var kCd = (10.2 / 8) * s
    var kLk = (7.8 / 8) * s
    var kMk = (6.2 / 8) * s
    var lkTxt, lkT, lkK, lkW, lkH, frac, veilH, bh, barY, progW, cdTxt
    if (locked) {
      fillRect(g, x, y, ss, ss, withAlpha(0x0A0C12, 140))
      lkK = (13.5 / 8) * s
      lkW = 7 * lkK
      lkH = 8 * lkK
      drawMiscIcon(g, 'lock', Math.round(x + ss / 2 - lkW / 2), Math.round(y + ss * (16.5 / 46) - lkH / 2), lkK)
      lkTxt = 'Lv.' + (sk.unlock || 1)
      v5Text(g, font, lkTxt, x + ss / 2, Math.round(y + ss * (33.5 / 46) - 4 * kLk), 7.8, s, V5.lockTxt, true, 'c', Math.max(4, ss - Math.round(2 * s)))
    } else if (rem > 0) {
      frac = total > 0 ? clamp01(rem / total) : 0
      fillRect(g, x, y, ss, ss, withAlpha(0x04060A, 130))
      veilH = Math.round(ss * frac)
      if (veilH > 0) fillRect(g, x, y, ss, veilH, withAlpha(0x000000, 70))
      bh = Math.max(1, Math.round(1.6 * s))
      barY = y + ss - bh
      fillRect(g, x, barY, ss, bh, (0xE60E0D0B | 0))
      progW = Math.round(ss * (1 - frac))
      if (progW > 0) fillRect(g, x, barY, progW, bh, V5.gold)
      cdTxt = (Math.ceil(rem / 100) / 10).toFixed(1) + 's'
      v5Text(g, font, cdTxt, x + ss / 2, Math.round(y + ss / 2 - 4 * kCd), 10.2, s, V5.cdTxt, true, 'c', Math.max(4, ss - Math.round(1 * s)))
    } else if (noMana) {
      fillRect(g, x, y, ss, ss, withAlpha(0x101A24, 155))
      v5Text(g, font, '마나', x + ss / 2, Math.round(y + ss * 0.16), 6.2, s, V5.manaTxt, true, 'c', Math.max(4, ss - 2))
      v5Text(g, font, '부족', x + ss / 2, Math.round(y + ss * 0.54), 6.2, s, V5.manaTxt, true, 'c', Math.max(4, ss - 2))
    }
    // 4) 방금 발동 — 금빛 섬광 + 얇은 금빛 외곽 번쩍임
    if (flashA > 0) {
      fillRect(g, x, y, ss, ss, withAlpha(0xFFFFF2B0, Math.round(flashA * 90)))
      var et = Math.max(1, Math.round(s))
      var gcol = withAlpha(0xFFFFE58A, Math.round(flashA * 220))
      fillRect(g, x - et, y - et, ss + et * 2, et, gcol)
      fillRect(g, x - et, y + ss, ss + et * 2, et, gcol)
      fillRect(g, x - et, y - et, et, ss + et * 2, gcol)
      fillRect(g, x + ss, y - et, et, ss + et * 2, gcol)
    }
    // 5) 법사 스킬 선택(프라이밍) — 황금 이중 발광 + 원소색 내부 링 + ▶ 마커
    if (isPrimed) {
      var pc1 = Math.floor(Number(isPrimed.c1) || 0) & 0xFFFFFF
      var pulse = 0.72 + 0.28 * Math.sin(now / 170)
      var glowA = Math.round(210 * pulse)
      var e1 = Math.max(1, Math.round(s))
      fillRect(g, x - e1, y - e1, ss + 2 * e1, e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - e1, y + ss, ss + 2 * e1, e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - e1, y - e1, e1, ss + 2 * e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x + ss, y - e1, e1, ss + 2 * e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x, y, ss, e1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x, y + ss - e1, ss, e1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x, y, e1, ss, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x + ss - e1, y, e1, ss, withAlpha(0xFF000000 | pc1, 235))
      var mkS = Math.max(3, Math.round(4 * s))
      var mkX = x + ss - mkS - Math.round(1 * s)
      var mkY = y + Math.round(1 * s)
      var mkT = Math.max(1, Math.round(s))
      fillRect(g, mkX, mkY, mkS, mkT, C.goldHi)
      fillRect(g, mkX + mkT, mkY + mkT, mkS - mkT * 2, mkT, C.goldHi)
      fillRect(g, mkX, mkY + mkT * 2, mkS, mkT, C.goldHi)
    }
  }

  // ── 빈 스킬 슬롯 1칸 — 기본 5칸은 비어 있고, 깔끔한 빈 타일만 보여 준다 (2026-12-24 SP 12트리) ──
  function drawEmptySkillSlot(g, font, x, y, ss, s) {
    var pad = Math.round(SLOT_PAD_D * s)
    var blitSz = Math.round(SLOT_TEX_D * s)
    if (!blitFull(g, 'skillTile', x - pad, y - pad, blitSz, blitSz)) {
      fillRect(g, x + pad, y + Math.round(2 * s), ss, ss, withAlpha(0x000000, 70))
      fillChamfer(g, x, y, ss, ss, Math.max(1, Math.round(8 * s)), V5.tileFallback)
    }
    // 빈 칸 표시 — 안쪽에 흐릿한 테두리만 (아이콘 없음)
    var et = Math.max(1, Math.round(s))
    var inn = Math.round(3 * s)
    var dim = withAlpha(0xFFFFFF, 30)
    fillRect(g, x + inn, y + inn, ss - inn * 2, et, dim)
    fillRect(g, x + inn, y + ss - inn - et, ss - inn * 2, et, dim)
    fillRect(g, x + inn, y + inn, et, ss - inn * 2, dim)
    fillRect(g, x + ss - inn - et, y + inn, et, ss - inn * 2, dim)
  }

  // ── 위 줄 스킬 5칸 바 — 판/테두리 없이 수평 정중앙 · 키캡 글자만 ─────────
  //   2026-12-24 SP 12트리: view.list 는 SkillTabCore.getSlots() 의 장착 슬롯 5칸(빈 칸은 null).
  // 2026-12-31 스킬 레벨 성장 — 쿨타임 막대 총량은 서버가 레벨 반영해 보낸 cdMs(rpg:hud_cd)를 우선 쓴다
  function hudSkillCdTotal(id, sk) {
    var list = cdState && cdState.skills ? cdState.skills : null
    var i
    if (list) {
      for (i = 0; i < list.length; i++) {
        if (String(list[i].id) === String(id) && Number(list[i].cdMs) > 0) return Number(list[i].cdMs)
      }
    }
    var total = Number(sk && sk.cooldownMs)
    if (!(total > 0)) total = Math.max(1, Number(sk && sk.cooldownSec || 1) * 1000)
    return total
  }
  function drawV5SkillBar(g, font, w, x0, y0, s, now, view, st) {
    if (!view || !st) return null
    var list = view.list
    if (!list || !list.length) return null
    var count = 5
    var ss = Math.max(4, Math.round(SLOT_D * s))
    var gap = Math.round(SLOT_GAP_D * s)
    var startX = Math.round(w / 2 - (ss * 5 + gap * 4) / 2)
    var sy = y0 + Math.round(SLOT_TOP_D * s)
    var accent = view.accent
    var ps = view.primed
    var primedId = (ps && ps.skill) ? String(ps.skill) : ''
    var keyTop = sy + Math.round(KEY_TEXT_DY_D * s)
    var keyMaxW = Math.max(4, ss + Math.round(6 * s))
    var i, sx, sk, rem, total, locked, cost, noMana, ready, isPrimed, keyLabel
    for (i = 0; i < count; i++) {
      sk = list.length > i ? list[i] : null
      sx = startX + i * (ss + gap)
      keyLabel = view.keyLabels[i] || ''
      if (!sk) {
        drawEmptySkillSlot(g, font, sx, sy, ss, s)
        if (keyLabel) v5Text(g, font, keyLabel, sx + ss / 2, keyTop, 9.4, s, V5.keyLocked, true, 'c', keyMaxW)
        continue
      }
      rem = (cdUntil[sk.id] || 0) - now
      if (rem < 0) rem = 0
      total = hudSkillCdTotal(sk.id, sk)
      locked = st.level < (sk.unlock || 1)
      cost = Math.max(0, Number(sk.manaCost) || 0)
      noMana = !locked && rem <= 0 && cost > 0 && st.mana < cost
      ready = !locked && rem <= 0 && !noMana
      isPrimed = (primedId && String(sk.id) === primedId && !locked && rem <= 0) ? ps : null
      drawSkillSlot(g, font, sx, sy, ss, s, sk, rem, total, locked, noMana, ready, now, isPrimed, accent)
      if (keyLabel) {
        v5Text(g, font, keyLabel, sx + ss / 2, keyTop, 9.4, s, locked ? V5.keyLocked : V5.keyHi, true, 'c', keyMaxW)
      }
    }
    return ss
  }

  // ── [1] HP · [2] MP 전용 포션 칸 — 프레임 선 없는 떠 있는 플라스크 ──────
  //    텍스처(v5_potion_hp/mp.png = 그림자 + 플라스크) 1 blit · 키 라벨 · 종류 · 개수(×N) · 쿨타임 덮개/초/게이지
  function drawV5Potion(g, font, x, s, y0, keyTxt, kind, count, rem, cd, now) {
    var isHp = kind === 'hp'
    var pw = Math.round(POT_W_D * s)
    var fl = Math.round(44 * s)
    var fx = x + Math.round((15.5 - 22) * s)
    var fy = y0 + Math.round((POT_Y_D + 33 - 22) * s)
    if (!blitFull(g, isHp ? 'potionHp' : 'potionMp', fx, fy, fl, fl)) {
      fillRect(g, x + Math.round(3 * s), y0 + Math.round((POT_Y_D + 22) * s), Math.round(25 * s), Math.round(20 * s), withAlpha(0x000000, 110))
      var fk = (27.5 / 8) * s
      drawPixScaled(g, PIX_FLASK, isHp ? PAL_FLASK_HP : PAL_FLASK_MP, x + Math.round(9 * s), y0 + Math.round((POT_Y_D + 20) * s), fk)
    }
    var keyTop = y0 + Math.round((POT_Y_D + 12 - 3.8) * s)
    var labTop = y0 + Math.round((POT_Y_D + 12 - 3.6) * s)
    v5Text(g, font, '[' + keyTxt + ']', x + Math.round(3 * s), keyTop, 7.6, s, V5.potKey, true, 'l', 0)
    v5Text(g, font, isHp ? 'HP' : 'MP', x + pw - Math.round(3 * s), labTop, 7.2, s, isHp ? V5.potHp : V5.potMp, true, 'r', 0)
    // 쿨타임 덮개 · 남은 초 · 하단 진행 게이지 (플라스크 몸통 영역)
    var boxX = x + Math.round(4 * s)
    var boxW = Math.round(23 * s)
    var boxY = y0 + Math.round((POT_Y_D + 17) * s)
    var boxH = Math.round(32 * s)
    var boxGap = Math.round(1 * s)
    if (rem > 0 && boxW > 2 && boxH > 2) {
      fillRect(g, boxX, boxY, boxW, boxH, (0xAA0B0A09 | 0))
      var frac = cd > 0 ? clamp01(rem / cd) : 0
      var secTxt = (Math.ceil(rem / 100) / 10).toFixed(1)
      var kSec = (7.6 / 8) * s
      v5Text(g, font, secTxt, boxX + boxW / 2, Math.round(boxY + boxH / 2 - 4 * kSec), 7.6, s, V5.goldHi, true, 'c', Math.max(4, boxW - boxGap))
      var barH = Math.max(1, Math.round(2 * s))
      var barY = boxY + boxH - barH
      fillRect(g, boxX, barY, boxW, barH, (0xE60E0D0B | 0))
      var pfill = Math.round(boxW * (1 - frac))
      if (pfill > 0) fillRect(g, boxX, barY, pfill, barH, V5.gold)
    }
    // 개수 (×N) — 오른쪽 아래, 0이면 회색
    var cntCol = count > 0 ? V5.count : V5.countDim
    v5Text(g, font, '×' + Math.max(0, Math.floor(count)), x + pw - Math.round(3 * s), y0 + Math.round((POT_Y_D + 44.5 - 5.8) * s), 11.6, s, cntCol, true, 'r', Math.max(4, pw - Math.round(4 * s)))
  }

  // ── HUD 전체 배치 — 하단 정중앙 2단 (위: 스킬 5칸 / 아래: Lv · HP · MP · EXP · 포션 2칸) ──
  function drawHud(g, font, w, h, now, snap) {
    var s = hudScaleFor(w, h)
    var totalW = Math.round(HUD_W_D * s)
    var totalH = Math.round(HUD_H_D * s)
    var x0 = Math.round((w - totalW) / 2)
    if (x0 < 1) x0 = 1
    var y0 = h - hudPadB(s) - totalH - vanillaHotbarLift()
    // 1) 아래 줄 드롭 섀도우 — 판/테두리 없이 부드러운 그림자만 (텍스처 1 blit)
    var shX = x0 + Math.round(SHADOW_X_D * s)
    var shY = y0 + Math.round(SHADOW_Y_D * s)
    var shW = Math.round(SHADOW_W_D * s)
    var shH = Math.round(SHADOW_H_D * s)
    if (shY + shH > h) shH = h - shY
    if (shY < 0) { shH = shH + shY; shY = 0 }
    if (!(shW > 0 && shH > 0) || !blitFull(g, 'panelShadow', shX, shY, shW, shH)) {
      fillRect(g, x0 + Math.round(30 * s), y0 + Math.round(112 * s), Math.round(500 * s), Math.round(14 * s), withAlpha(0x000000, 46))
    }
    // 2) 위 줄 — 떠 있는 스킬 5칸 (직업 없으면 생략)
    if (snap.view) drawV5SkillBar(g, font, w, x0, y0, s, now, snap.view, snap.st)
    // 2.5) 포션 [2] MP 위 — 회피기(스텝·구르기 공유) 쿨타임 아이콘 1칸
    drawDodgeCooldown(g, font, x0, y0, s, now)
    // 3) 아래 줄 — 레벨(아이콘 없음)
    drawV5Level(g, font, x0, y0, s, snap.st.level)
    // 4) 아래 줄 — 얇은 HP · MP · EXP 바
    var bx = x0 + Math.round(BAR_X_D * s)
    var bw = Math.round(BAR_W_D * s)
    var hpY = y0 + Math.round(86.5 * s)
    var hpH = Math.max(1, Math.round(7.4 * s))
    drawV5Hp(g, font, bx, hpY, bw, hpH, s, y0, snap.hp, snap.maxHp, snap.absorb, now)
    var mpY = y0 + Math.round(104.6 * s)
    var mpH = Math.max(1, Math.round(6.2 * s))
    drawV5Mp(g, font, bx, mpY, bw, mpH, s, y0, snap.st.mana, snap.st.manaMax, now)
    drawV5Exp(g, font, bx, s, y0, bw, snap.st)
    // 5) 전용 포션 2칸 — [1] HP · [2] MP
    var potX1 = x0 + Math.round(POT1_X_D * s)
    var potX2 = x0 + Math.round(POT2_X_D * s)
    var p = potionSnap
    if (!p) { refreshPotionSnap(); p = potionSnap }
    if (p) {
      drawV5Potion(g, font, potX1, s, y0, '1', 'hp', p.hp, p.healRem, p.healCd, now)
      drawV5Potion(g, font, potX2, s, y0, '2', 'mp', p.mp, p.manaRem, p.manaCd, now)
    }
  }

  // ── tick 마다 한 번만 계산하는 HUD 스냅숏 (렌더는 읽기만 한다) ──────
  var hudSnap = null
  // 2026-12-24 SP 12트리 — 하단 5칸은 SkillTabCore.getSlots() 의 장착 슬롯(기본 전부 빈 칸)을 그대로 보여 준다.
  //   스킬 아이콘·쿨타임·마나 부족·잠금은 장착된 스킬이 있을 때만, 빈 칸은 깔끔한 빈 타일로 그린다.
  function buildSkillView(st) {
    if (!S || !st || !st.job) return null
    var T = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
    var slots = null
    try { if (T && typeof T.getSlots === 'function') slots = T.getSlots() } catch (eSlots) { slots = null }
    if (!slots) slots = []
    var jobNow = String(st.job)
    var rStyle = (jobNow === 'rogue') ? rogueStyleNow() : ''
    var wStyle = (jobNow === 'warrior') ? warriorStyleNow() : ''
    var aStyle = (jobNow === 'archer') ? archerStyleNow() : ''
    var mStyle = (jobNow === 'mage') ? mageStyleNow() : ''
    var arr = []
    var keys = []
    var i, s, id, sk
    for (i = 0; i < 5; i++) {
      s = slots.length > i ? slots[i] : null
      id = s ? String(s.skill || '') : ''
      sk = null
      if (id) {
        try { sk = (typeof S.byId === 'function') ? S.byId(id) : null } catch (eById) { sk = null }
      }
      arr.push(sk || null)
      keys.push(s ? compactKeyLabel(s.keyLabel) : '')
    }
    var tree = skillTreeOf(jobNow, rStyle, wStyle, aStyle, mStyle)
    return { list: arr, keyLabels: keys, tree: tree, accent: tree ? tree.accent : C.bronze, primed: primedSkillOf() }
  }
  function refreshHudSnap() {
    if (!mc || !mc.player) { hudSnap = null; return }
    var now = Date.now()
    var hp = 20, maxHp = 20, absorb = 0
    try { hp = Number(mc.player.getHealth()); if (!isFinite(hp)) hp = 20 } catch (eHp) {}
    try { maxHp = Number(mc.player.getMaxHealth()); if (!(maxHp > 0)) maxHp = 20 } catch (eMx) {}
    try { absorb = Number(mc.player.getAbsorptionAmount()); if (!isFinite(absorb)) absorb = 0 } catch (eAb) {}
    var st = resolveState()
    // 피격 감지 — 체력이 줄면 체력바를 번쩍인다
    if (lastHp >= 0 && hp < lastHp - 0.001) hitFlashUntil = now + 380
    lastHp = hp
    // 마나 사용 감지 — 마나가 줄면 마나바를 번쩍인다
    if (lastMana >= 0 && st.mana < lastMana - 0.5 && st.manaMax > 0) manaFlashUntil = now + 320
    lastMana = st.mana
    refreshPotionSnap()
    hudSnap = { hp: hp, maxHp: maxHp, absorb: absorb, st: st, at: now, view: buildSkillView(st) }
  }

  function onHud(event) {
    if (JavaHud) return // 자바 HUD 가 그린다
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    var heEditing = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
    try { if (mc.screen != null && !heEditing) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    if (!isRrpgClient()) { lastHp = -1; lastMana = -1; return }
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var size = screenSize(g)
    var now = Date.now()
    var snap = hudSnap
    if (!snap) {
      refreshHudSnap()
      snap = hudSnap
      if (!snap) return
    }
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(기존과 0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('rpg_hud', size.w, size.h)
      if (heOff && heOff.hidden) return
    }
    // HUD 전체(반투명 fill 포함)를 블렌드 켜진 상태로 그린다 — 끝나면 셰이더 색 원복
    var blendPrev = blendBegin()
    var hePose = false
    try {
      if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
        var heSc = hudScaleFor(size.w, size.h)
        var heTw = Math.round(HUD_W_D * heSc)
        var heTh = Math.round(HUD_H_D * heSc)
        var heX = Math.round((size.w - heTw) / 2)
        if (heX < 1) heX = 1
        var heY = size.h - hudPadB(heSc) - heTh - vanillaHotbarLift()
        hePose = !!HudEditApi.beginPose(g, 'rpg_hud', heX, heY, heTw, heTh)
      }
      drawHud(g, font, size.w, size.h, now, snap)
    } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
      blendEnd(blendPrev)
    }
  }


  // ── 자바 HUD (raks_mobs RpgHudRenderer, 2026-12-26) ──────────────
  //   매 프레임 그리기는 자바가 하고, JS 는 틱마다 상태만 밀어 넣는다(spark HUD 23% 절감).
  //   클래스가 없으면(구 jar) 기존 JS 그리기로 폴백한다.
  var JavaHud = null
  try { JavaHud = Java.loadClass('com.raks.mobs.client.RpgHudRenderer') } catch (eJH) { JavaHud = null }
  if (JavaHud && typeof JavaHud.pushState !== 'function') JavaHud = null
  function pushJavaHud() {
    if (!JavaHud) return
    try {
      // HUD 편집(2026-12-30) — 자바 렌더러에 오프셋·배율·편집중 플래그를 넘긴다(틱마다)
      if (typeof JavaHud.pushLayout === 'function') {
        var heLay = (HudEditApi && typeof HudEditApi.getOffset === 'function') ? HudEditApi.getOffset('rpg_hud') : null
        var heEd = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
        JavaHud.pushLayout(heLay ? (Number(heLay.dx) || 0) : 0, heLay ? (Number(heLay.dy) || 0) : 0, heLay ? (Number(heLay.scale) || 1) : 1, heEd ? 1 : 0)
        // HUD 편집 숨김(2026-12-31) — 자바 렌더러가 0 ops 로 안 그리게 한다 (구 jar 는 pushHidden 없음 → 숨김 미지원)
        if (typeof JavaHud.pushHidden === 'function') JavaHud.pushHidden((heLay && heLay.hidden) ? 1 : 0)
      }
      var snap = hudSnap
      if (!snap) return
      var st = snap.st
      var now = Date.now()
      JavaHud.pushState(st.level, st.exp, st.need, st.maxed ? 1 : 0, st.mana, st.manaMax,
        vanillaHotbarMode() ? 1 : 0, (snap.view && st.job) ? 1 : 0)
      var view = snap.view
      var i, sk, rem, total, locked, cost, noMana, isPrimed, primedColor
      for (i = 0; i < 5; i++) {
        sk = (view && view.list && view.list.length > i) ? view.list[i] : null
        if (!sk) {
          JavaHud.pushSkill(i, '', (view && view.keyLabels && view.keyLabels[i]) || '', 0, 1, 0, 0, 0, -1, 1, 1)
          continue
        }
        rem = (cdUntil[sk.id] || 0) - now
        if (rem < 0) rem = 0
        total = hudSkillCdTotal(sk.id, sk)
        locked = st.level < (sk.unlock || 1)
        cost = Math.max(0, Number(sk.manaCost) || 0)
        noMana = !locked && rem <= 0 && cost > 0 && st.mana < cost
        isPrimed = (view.primed && view.primed.skill && String(sk.id) === String(view.primed.skill) && !locked && rem <= 0) ? view.primed : null
        primedColor = isPrimed ? (Math.floor(Number(isPrimed.c1) || 0) & 0xFFFFFF) : -1
        JavaHud.pushSkill(i, iconKeyOf(sk.id), (view.keyLabels && view.keyLabels[i]) || '',
          rem, total, locked ? 1 : 0, noMana ? 1 : 0,
          Math.max(0, (flashUntil[sk.id] || 0) - now), primedColor, sk.unlock || 1, 0)
      }
      var p = potionSnap
      if (!p) { refreshPotionSnap(); p = potionSnap }
      if (p) JavaHud.pushPotion(p.hp, p.mp, p.healRem, p.healCd, p.manaRem, p.manaCd)
      if (dodgeCdApi()) {
        refreshDodgeSnap(now)
        var cd = dodgeCdSnap
        var flashLeft = dodgeFlashUntil - now
        var flashA = flashLeft > 0 ? Math.round(92 * clamp01(flashLeft / DODGE_FLASH_MS)) : 0
        JavaHud.pushDodge(1, cd.active ? 1 : 0, clamp01(cd.progress), Math.max(0, cd.remainMs), flashA)
      } else {
        JavaHud.pushDodge(0, 0, 1, 0, 0)
      }
    } catch (ePush) { logOnce('javaHudPush', ePush) }
  }

  function registerHud() {
    try {
      NativeEvents.onEvent('LOW', POST_EVENT, function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onHud(event) } catch (e) { logOnce('hud', e) }
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerHud()


  // ══════════════════════════════════════════════════════════════
  // 5) RRPG 핫바 잠금 — 바닐라 핫바 숨김 + 1번 칸(무기) 고정 + 키 1~9 소비 + 휠 차단 + Q 버리기 차단
  //    · RRPG(kubejs:rrpg · kubejs:rrpg_boss) 에서만. 키 1/2 는 RpgPotionQuick_Client_v1.js 가 HP/MP 포션으로 가로챈다.
  //    · 2026-12-24: InputEvent$Key 는 NeoForge 1.21.1 에서 취소 불가(ICancellableEvent 아님) →
  //      키가 눌리면 바닐라 KeyboardHandler 가 KeyMapping.click 으로 대기열을 이미 채운 뒤 이 이벤트를 쏜다.
  //      그래서 여기서 즉시 keyHotbarSlots[0..8] 클릭 대기열을 비우고(consumeClick · setDown false)
  //      선택 슬롯을 0으로 고정한다 — 다음 tick 의 handleKeybinds 가 슬롯 1~9 를 잠깐 고르는 일이 없어
  //      무기 교체 바빙(equip animation)·흔들림이 0% 다. 키 1/2 를 눌러도 포션만 마시고 무기는 안 바뀐다.
  //    · Q(key.drop) 도 같은 방식으로 클릭 대기열을 비워 클라 단계에서 100% 막는다(서버 가드 이중 차단).
  //    · 생활 월드에서는 아무것도 가로채지 않는다 — 바닐라 핫바·키·휠·Q 100% 복구.
  // ══════════════════════════════════════════════════════════════
  var HOTBAR_IGNORE_KEYS = {
    49: true, 50: true, 51: true, 52: true, 53: true, 54: true, 55: true, 56: true, 57: true
  }  // 숫자키 1~9 (포션 1/2 포함 — 슬롯 전환·무기 교체 모션 0%)
  var KEY_EVENT_CLS = 'net.neoforged.neoforge.client.event.InputEvent$Key'
  var SCROLL_EVENT_CLS = 'net.neoforged.neoforge.client.event.InputEvent$MouseScrollingEvent'
  function playerInventory() {
    if (!mc || !mc.player) return null
    var inv = null
    try { if (typeof mc.player.getInventory === 'function') inv = mc.player.getInventory() } catch (e0) { inv = null }
    if (!inv) { try { inv = mc.player.inventory } catch (e1) { inv = null } }
    return inv
  }
  function selectedSlotNow() {
    var inv = playerInventory()
    if (!inv) return -1
    var v = NaN
    try { v = Number(inv.selected) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(inv.selectedSlot) } catch (e1) { v = NaN } }
    return isNaN(v) ? -1 : Math.floor(v)
  }
  function drainHotbarKeyClicks() {
    var arr = null
    try { arr = mc.options.keyHotbarSlots } catch (e0) { arr = null }
    if (!arr) return
    var i, km, n
    for (i = 0; i < arr.length; i++) {
      km = arr[i]
      if (!km) continue
      try {
        if (typeof km.consumeClick === 'function') {
          n = 0
          while (n < 8 && km.consumeClick()) n++
        }
      } catch (e1) {}
      try { if (typeof km.setDown === 'function') km.setDown(false) } catch (e2) {}
    }
  }
  var CarriedItemPacketCls = null
  var carriedPacketTried = false
  function sendCarriedSlotToServer(slot) {
    // 바닐라 핫바 키·휠 전환은 클라+서버를 함께 바꾸므로, 강제로 되돌릴 때는 서버에도 슬롯 0 을 알려야
    // 서버 스크립트(RpgJob_Server · RpgLevel_Server 등)가 읽는 selected 가 어긋나지 않는다.
    try {
      if (!carriedPacketTried) {
        carriedPacketTried = true
        try { CarriedItemPacketCls = Java.loadClass('net.minecraft.network.protocol.game.ServerboundSetCarriedItemPacket') } catch (eP) { CarriedItemPacketCls = null }
      }
      if (!CarriedItemPacketCls) return false
      var conn = null
      try { conn = mc.player.connection } catch (eC) { conn = null }
      if (!conn || typeof conn.send !== 'function') return false
      conn.send(new CarriedItemPacketCls(Math.floor(Number(slot) || 0)))
      return true
    } catch (eSnd) { return false }
  }
  function forceSlotZero() {
    var inv = playerInventory()
    if (!inv) return
    if (selectedSlotNow() !== 0) {
      try { inv.selected = 0 } catch (e0) {}
      if (selectedSlotNow() !== 0) { try { inv.selectedSlot = 0 } catch (e1) {} }
      if (selectedSlotNow() === 0) sendCarriedSlotToServer(0)
    }
  }
  function canLockHotbarNow() {
    if (!mc || !mc.player) return false
    if (!isRrpgClient()) return false
    if (vanillaHotbarMode()) return false   // 2026-12-25 바닐라 핫바 모드 — 휠·1~9·Q 바닐라 그대로
    return true
  }
  // Q(key.drop) 키 매핑 — 기본 Q(GLFW 81). 사용자가 다른 키로 바꿨으면 KeyMapping.matches 로 잡는다.
  function dropKeyMatches(key, scanCode) {
    var km = null
    try { km = mc.options.keyDrop } catch (e0) { km = null }
    if (km) {
      try { if (typeof km.matches === 'function') return !!km.matches(Number(key) || 0, Number(scanCode) || 0) } catch (e1) {}
    }
    return Number(key) === 81
  }
  function drainDropClicks() {
    try {
      var km = mc.options.keyDrop
      if (!km) return
      var n = 0
      if (typeof km.consumeClick === 'function') { while (n < 8 && km.consumeClick()) n++ }
      if (typeof km.setDown === 'function') km.setDown(false)
    } catch (e0) {}
  }
  function onHotbarKeyEvent(event) {
    try {
      var key = 0, scanCode = 0, action = 0
      try { key = Number(event.getKey()) } catch (e0) { key = Number(event.key) || 0 }
      try { scanCode = Number(event.getScanCode()) } catch (eSC0) { scanCode = Number(event.scanCode) || 0 }
      try { action = Number(event.getAction()) } catch (e1) { action = Number(event.action) || 0 }
      if (!HOTBAR_IGNORE_KEYS[key] && !dropKeyMatches(key, scanCode)) return
      if (!canLockHotbarNow()) return
      try { if (mc.screen != null) return } catch (eS) {}
      // InputEvent$Key 는 취소 불가(NeoForge 1.21.1) — setCanceled 는 목/구버전 호환용으로만 시도
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
      drainHotbarKeyClicks()
      drainDropClicks()
      forceSlotZero()
    } catch (e) { logOnce('hotbarkey', e) }
  }
  function onMouseScrollEvent(event) {
    try {
      if (!canLockHotbarNow()) return
      try { if (mc.screen != null) return } catch (eS) {}
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
      drainHotbarKeyClicks()
      forceSlotZero()
    } catch (e) { logOnce('scroll', e) }
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent(KEY_EVENT_CLS, function (event) { onHotbarKeyEvent(event) })
      NativeEvents.onEvent(SCROLL_EVENT_CLS, function (event) { onMouseScrollEvent(event) })
    }
  } catch (eRegLock) { logOnce('lockReg', eRegLock) }
  // tick 시작(NeoForge ClientTickEvent$Pre) — handleKeybinds 보다 먼저 대기열을 비워 한 프레임도 슬롯이 흔들리지 않게
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.ClientTickEvent$Pre', function (event) {
        try {
          if (!canLockHotbarNow()) return
          drainHotbarKeyClicks()
          drainDropClicks()
          forceSlotZero()
        } catch (eTickPre) { logOnce('tickpre', eTickPre) }
      })
    }
  } catch (eRegTickPre) { logOnce('tickpreReg', eRegTickPre) }

  function onClientTick() {
    try {
      if (!mc || !mc.player) return
      if (!isRrpgClient()) {
        if (hotbarMode) hotbarMode = false   // RRPG 를 나가면 바닐라 핫바 모드 자동 OFF
        lastHp = -1
        lastMana = -1
        hudSnap = null
        return
      }
      if (vanillaHotbarMode()) {
        // 바닐라 핫바 모드 — 슬롯 선택·휠·1~9 를 가로채지 않는다(바닐라 핫바 그대로 조작)
        refreshHudSnap()
        pushJavaHud()
        return
      }
      // RRPG — 항상 1번 칸(무기) 고정 + 1~9 칸 클릭 대기열 비움 + Q 버리기 클릭 대기열 비움
      drainHotbarKeyClicks()
      drainDropClicks()
      forceSlotZero()
      // HP/MP/EXP/포션/스킬 스타일 등 상태 계산은 tick 에서만
      refreshHudSnap()
      pushJavaHud()
    } catch (e) { logOnce('tick', e) }
  }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { onClientTick() })
    }
  } catch (eRegTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eRegTick) }

  // HUD 편집 등록(2026-12-30) — 기본 자리: 화면 하단 정중앙 · 설계 560×132 × hudScaleFor(w,h) · 바닐라 핫바 모드면 24px 위
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('rpg_hud', {
        label: 'RRPG 전투 HUD',
        bounds: function (w, h) {
          var sc = hudScaleFor(w, h)
          var tw = Math.round(HUD_W_D * sc)
          var th = Math.round(HUD_H_D * sc)
          var xx = Math.round((w - tw) / 2)
          if (xx < 1) xx = 1
          var yy = h - hudPadB(sc) - th - vanillaHotbarLift()
          return { x: xx, y: yy, w: tw, h: th }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 (RRPG 전용 바닐라 HUD 6종 숨김[+핫바] · 5번 울트라 미니멀 클린 HUD — 하단 정중앙 납작 2단[설계 560×132 · 노 프레임 드롭 섀도우] · 위 줄 떠 있는 스킬 5칸[체력바 바로 위 2~3px 밀착 · 아이콘 타일·키캡 글자·쿨타임·잠금·프라이밍] · 아래 줄 Lv(아이콘 없음)·얇은 HP/MP/EXP 직선 바·[1] HP/[2] MP 떠 있는 포션 · 핫바 1번칸 고정·키1~9 소비(무기 교체 모션 0%)·휠 차단·Q 버리기 차단·채팅/액션바 HUD 위로 · 생활 월드 기본 UI 복귀)')
})()
