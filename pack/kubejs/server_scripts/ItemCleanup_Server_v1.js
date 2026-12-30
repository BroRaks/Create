// kubejs/server_scripts/ItemCleanup_Server_v1.js
// 🧹 주기적 바닥 드랍템 자동 청소 (서버 전용)
//
// ── 목표 ────────────────────────────────────────────────────────
//   바닥에 떨어진 아이템(minecraft:item 엔티티)만 15분마다 정리한다.
//   30 · 20 · 10초 전에는 각 1회(약 2.5초 표시) 배너만 띄우고,
//   5 · 4 · 3 · 2 · 1초 전에는 1초씩 이어서 카운트다운 배너를 띄운 뒤 정리하고,
//   몇 개를 지웠는지 · 몇 개를 안전하게 남겼는지 완료 배너로 알린다(채팅 방송 없음).
//   알림음(block.note_block.pling)은 30 · 5 · 4 · 3 · 2 · 1초에 울린다 — 30·5·4·3·2초는 피치 1.0,
//   1초는 피치 1.5 로 올려 '땡!'. 20 · 10초는 무음(배너만).
//   서버 렉의 큰 몫이 바닥 아이템이므로, 몹·기계·설치물은 손대지 않는다.
//
// ── 알림 (2026-12-20 변경 — 형락님 요청) ────────────────────────
//   · 배너 : 접속자 전원에게 cleanup:banner 패킷 { kind, sec, title, sub, sound, holdMs }
//            → client_scripts/ItemCleanup_Client_v1.js 가 RenderGuiEvent$Post 에서 그린다
//   · 소리 : 30 · 5 · 4 · 3 · 2 · 1초에만 player.playNotifySound(NOTE_BLOCK_PLING, PLAYERS, 1.0, 피치)
//            30·5·4·3·2초 = 1.0 · 1초 = 1.5 (20 · 10초는 무음)
//   · 채팅 : 접속자 전원 공지 없음. OP 명령 응답(reply)과 콘솔 로그만 남긴다
//   · 공용 상수(문구 · 색 · 배치 · 피치) : startup_scripts/ItemCleanup_Shared_v1.js
//
// ── 절대 건드리지 않는 것 ───────────────────────────────────────
//   1) 종류가 minecraft:item 이 아닌 모든 엔티티
//      몹 · 가축 · 아이템 액자 · 갑옷 거치대 · 보트 · 광산 수레 · 투사체 ·
//      무덤(gravestone:gravestone 블록) · Create 기계 부품 등. 필터는 종류 문자열 하나뿐이다.
//   2) 방금 떨어진 아이템 — Age < 600틱(30초). 플레이어가 버린 것을 다시 줍거나
//      시야에 두고 고를 시간을 준다.
//   3) 수명이 무한인 아이템 — Age < 0 (보통 -32768). 퀘스트·전시용으로 일부러
//      남겨 둔 아이템이라 바닐라도 지우지 않는다.
//   4) 귀중품 — VALUABLE 목록(네더라이트 · 네더의 별 · 엘리트라 · 삼지창 · 메이스 ·
//      토템 · 드래곤 알 등). 이름이 바뀐 장비도 여기 해당한다.
//   5) 강화 · 각인 · 감정 장비 — custom_data(fsys_*) 가 붙은 아이템과
//      인첸트가 붙은 장비 · 마법부여 책(이 서버에서 인첸트는 플레이어가 만든 값).
//   6) 내용물이 든 컨테이너 — 셰이커 박스 · 가방(bundle) · 블록 엔티티 데이터.
//   7) 이름을 붙인 아이템 (custom_name).
//   8) Create 기계 위 아이템 — 아래/자기 칸의 블록이 create 계열(벨트 · 디포 · 깔때기 등)이면
//      공장 자동화에서 기다리는 아이템이므로 남긴다.
//   값을 못 읽어 판단이 안 되는 경우에도 지우지 않는다 — 실패 방향은 항상 '남김'.
//   빈 아이템 엔티티(아이템이 든 통이 비어 있는 것)만 예외로, 잃을 것이 없으므로 지운다.
//
// ── 방식 ────────────────────────────────────────────────────────
//   ServerEvents.tick 에서 틱을 세다가(20틱 = 1초) 주기에 닿으면 한 번 훑는다.
//   매 틱 하는 일은 카운터 증가뿐이라 부담이 없다.
//   훑을 때는 server.getAllLevels() 의 로드된 엔티티만 본다 — 청크가 꺼진 곳은
//   어차피 엔티티도 없다.
//
// ── 명령 (OP 전용 · 권한 2) ─────────────────────────────────────
//   /청소                 지금 바로 정리 (카운트다운 없이)
//   /청소 지금            위와 같음
//   /청소 시작 [초]        초 카운트다운 뒤 정리 (기본 10초, 3~60초)
//   /청소 상태            켜짐/꺼짐 · 주기 · 다음 청소까지 · 남긴 것 요약
//   /청소 켜기 · /청소 끄기  자동 청소 켜고 끄기 (server.persistentData 저장 — 재시작 유지)
//   /청소 주기 <분>        주기 변경 (1~120분, 저장)
//   /clearlag ...         영문 별칭 (now / start / status / on / off / interval)
//
// ── 설정 키 (server.persistentData) ─────────────────────────────
//   itemcleanup_enabled      '1' | '0'
//   itemcleanup_interval_min '15' 같은 분 단위 문자열

;(function () {
  'use strict'

  var TPS = 20                    // 틱/초
  var TICKS_PER_MIN = 60 * TPS    // 1200
  var DEFAULT_INTERVAL_MIN = 15
  var MIN_INTERVAL_MIN = 1
  var MAX_INTERVAL_MIN = 120
  var WARN_SEC = [30, 20, 10, 5, 4, 3, 2, 1]
  var PREVIEW_SHOW_MS = 2500       // 30 · 20 · 10초 예고 — 1회 표시 시간
  var STEP_SHOW_MS = 1000          // 5 · 4 · 3 · 2 · 1초 — 1초씩 이어서
  var MIN_AGE_TICKS = 600         // 30초 — 이보다 최근에 떨어진 아이템은 남긴다
  var DEFAULT_MANUAL_SEC = 10
  var OP_LEVEL = 2
  var KEY_ENABLED = 'itemcleanup_enabled'
  var KEY_INTERVAL = 'itemcleanup_interval_min'
  var ITEM_ID = 'minecraft:item'
  var CH_BANNER = 'cleanup:banner'   // startup_scripts/ItemCleanup_Shared_v1.js 의 CHANNEL 과 같은 값
  var SOUND_VOL = 1.0
  // 공용 정의 — startup 스크립트가 먼저 로드된다. 없으면 같은 값의 폴백을 쓴다.
  var SH = (typeof global !== 'undefined' && global.ItemCleanupShared) ? global.ItemCleanupShared : null
  if (SH && SH.TIMING) {
    try {
      if (Number(SH.TIMING.PREVIEW_SHOW_MS) > 0) PREVIEW_SHOW_MS = Number(SH.TIMING.PREVIEW_SHOW_MS)
      if (Number(SH.TIMING.STEP_SHOW_MS) > 0) STEP_SHOW_MS = Number(SH.TIMING.STEP_SHOW_MS)
    } catch (eShT) {}
  }

  // 남길 귀중품 (id 그대로 비교). 목록에 없는 id 는 아무 영향이 없으므로
  // 오타가 있어도 게임이 멈추지 않고 그 아이템만 보호에서 빠진다.
  var VALUABLE = {
    'minecraft:netherite_ingot': 1,
    'minecraft:netherite_scrap': 1,
    'minecraft:netherite_block': 1,
    'minecraft:netherite_upgrade_smithing_template': 1,
    'minecraft:ancient_debris': 1,
    'minecraft:nether_star': 1,
    'minecraft:elytra': 1,
    'minecraft:dragon_egg': 1,
    'minecraft:dragon_head': 1,
    'minecraft:enchanted_golden_apple': 1,
    'minecraft:totem_of_undying': 1,
    'minecraft:echo_shard': 1,
    'minecraft:heavy_core': 1,
    'minecraft:mace': 1,
    'minecraft:trident': 1,
    'minecraft:recovery_compass': 1,
    'minecraft:conduit': 1,
    'minecraft:heart_of_the_sea': 1,
    'minecraft:written_book': 1,
    'minecraft:filled_map': 1,
    'minecraft:enchanted_book': 1
  }

  var S = {
    enabled: null,        // null = 아직 persistentData 를 안 읽음
    intervalMin: 0,       // 0 = 아직 안 읽음
    elapsed: 0,           // 이번 주기에서 센 틱
    manual: 0,            // 수동 카운트다운 남은 틱
    server: null,
    errorLogged: false,
    last: null            // 마지막 정리 결과
  }

  var warned = {}

  function warn(msg) {
    try { console.warn('[청소] ' + msg) } catch (e) {}
  }

  function warnOnce(key, msg) {
    if (warned[key]) return
    warned[key] = 1
    warn(msg)
  }

  function intOr(v, def) {
    var n = Math.floor(Number(v))
    if (isNaN(n)) return def
    return n
  }

  function clampInt(v, lo, hi) {
    var n = intOr(v, lo)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 설정 — server.persistentData (서버 재시작해도 유지)
  // ══════════════════════════════════════════════════════════════
  function loadSettings(server) {
    if (S.enabled !== null && S.intervalMin > 0) return
    if (S.enabled === null) {
      S.enabled = true                       // 기본값: 켜짐
      try {
        var v = String(server.persistentData.getString(KEY_ENABLED) || '')
        if (v === '0') S.enabled = false
      } catch (e1) { warnOnce('loadEnabled', '설정 읽기 실패, 켜짐으로 동작: ' + e1) }
    }
    if (!(S.intervalMin > 0)) {
      S.intervalMin = DEFAULT_INTERVAL_MIN    // 기본값: 15분
      try {
        var m = intOr(String(server.persistentData.getString(KEY_INTERVAL) || ''), DEFAULT_INTERVAL_MIN)
        if (m >= MIN_INTERVAL_MIN && m <= MAX_INTERVAL_MIN) S.intervalMin = m
      } catch (e2) { warnOnce('loadInterval', '주기 설정 읽기 실패, 15분으로 동작: ' + e2) }
    }
  }

  function saveSettings(server) {
    if (!server) return
    try { server.persistentData.putString(KEY_ENABLED, S.enabled ? '1' : '0') } catch (e1) {
      warnOnce('saveEnabled', '켜짐/꺼짐 저장 실패: ' + e1)
    }
    try { server.persistentData.putString(KEY_INTERVAL, String(S.intervalMin)) } catch (e2) {
      warnOnce('saveInterval', '주기 저장 실패: ' + e2)
    }
  }

  function intervalTicks() {
    var m = S.intervalMin > 0 ? S.intervalMin : DEFAULT_INTERVAL_MIN
    return m * TICKS_PER_MIN
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 알림 — 핫바 위 배너 패킷 + 알림음 (채팅 방송 없음)
  //    · 배너 : 접속자 전원에게 cleanup:banner 패킷 (클라이언트가 그림)
  //    · 소리 : 30 · 5 · 4 · 3 · 2 · 1초에만 그 플레이어에게 playNotifySound (30·5·4·3·2초 1.0 · 1초 1.5)
  // ══════════════════════════════════════════════════════════════
  function onlinePlayers(server) {
    var list = []
    if (!server) return list
    var src = null
    try { src = server.players } catch (e1) { src = null }
    if (!src) { try { src = server.playerList.players } catch (e2) { src = null } }
    if (!src) return list
    try {
      if (typeof src.size === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) list.push(src.get(i))
      } else if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) list.push(src[j])
      }
    } catch (e3) {}
    return list
  }

  // 공용 정의(Shared)가 있으면 그 문구/피치를 쓰고, 없으면 같은 값으로 돌아간다.
  function countdownTitle(sec) {
    if (SH && typeof SH.countdownTitle === 'function') { try { return String(SH.countdownTitle(sec)) } catch (e1) {} }
    return '청소 ' + sec + '초 전'
  }
  function countdownSubtitle() {
    if (SH && typeof SH.countdownSub === 'function') { try { return String(SH.countdownSub()) } catch (e1) {} }
    return '바닥 아이템이 사라집니다 (방금 떨어진 아이템 · 귀중품 · 강화 장비 · Create 기계 위 제외)'
  }
  function doneTitle() {
    if (SH && typeof SH.doneTitle === 'function') { try { return String(SH.doneTitle()) } catch (e1) {} }
    return '청소 완료'
  }
  function errorTitle() {
    if (SH && typeof SH.errorTitle === 'function') { try { return String(SH.errorTitle()) } catch (e1) {} }
    return '청소 오류'
  }
  function errorSubtitle() {
    if (SH && typeof SH.errorSub === 'function') { try { return String(SH.errorSub()) } catch (e1) {} }
    return '정리 중 오류가 났습니다. 서버 로그를 확인해 주세요.'
  }
  function soundPitchFor(sec) {
    if (SH && typeof SH.soundPitch === 'function') { try { return Number(SH.soundPitch(sec)) || 0 } catch (e1) {} }
    if (sec === 30 || sec === 5 || sec === 4 || sec === 3 || sec === 2) return 1.0
    if (sec === 1) return 1.5
    return 0
  }
  function soundVolume() {
    if (SH && SH.SOUND_VOL !== undefined) { var v = Number(SH.SOUND_VOL); if (v > 0 && isFinite(v)) return v }
    return SOUND_VOL
  }

  function sendBanner(server, payload) {
    if (!server || !payload) return 0
    var players = onlinePlayers(server)
    if (players.length === 0) return 0   // 아무도 없으면 보낼 곳이 없다 (정리는 그대로 한다)
    var sent = 0
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p) continue
      try {
        if (typeof p.sendData === 'function') { p.sendData(CH_BANNER, payload); sent++ }
      } catch (e1) {}
    }
    return sent
  }

  // 알림음 — 1.21.1 SoundEvents.NOTE_BLOCK_PLING (Holder 로 감싸진 경우 value() 로 벗긴다)
  var SE_CLASS = 0
  var SE_TRIED = false
  function soundEventsClass() {
    if (!SE_TRIED) {
      SE_TRIED = true
      try { SE_CLASS = Java.loadClass('net.minecraft.sounds.SoundEvents') || false } catch (eSe) { SE_CLASS = false }
    }
    return SE_CLASS || null
  }
  var SS_CLASS = 0
  var SS_TRIED = false
  function soundSourceClass() {
    if (!SS_TRIED) {
      SS_TRIED = true
      try { SS_CLASS = Java.loadClass('net.minecraft.sounds.SoundSource') || false } catch (eSs) { SS_CLASS = false }
    }
    return SS_CLASS || null
  }
  function notePlingEvent() {
    var se = soundEventsClass()
    if (!se) return null
    try {
      var raw = se.NOTE_BLOCK_PLING
      if (raw === undefined || raw === null) return null
      try { if (typeof raw.value === 'function') { var v = raw.value(); if (v) return v } } catch (e1) {}
      return raw
    } catch (e2) { return null }
  }

  // 그 초(30 · 5 · 4 · 3 · 2 · 1)에만 그 플레이어에게 알림음을 보낸다 (30·5·4·3·2초 1.0 · 1초 1.5).
  //   단, 메뉴 화면에서 '청소 알림음'을 끈 플레이어('raks_menu_cleanupSound' = '0')에게는 보내지 않는다 (2026-12-20).
  function playCountdownSound(player, sec) {
    if (!player) return false
    try {
      var pd = player.persistentData
      if (pd && typeof pd.getString === 'function') {
        var pref = String(pd.getString('raks_menu_cleanupSound') || '')
        if (pref === '0') return false
      }
    } catch (ePref) {}
    var pitch = soundPitchFor(sec)
    if (!(pitch > 0)) return false
    var ev = notePlingEvent()
    if (!ev) return false
    var ss = soundSourceClass()
    if (!ss) return false
    var src = ss.PLAYERS
    if (!src) return false
    try {
      if (typeof player.playNotifySound === 'function') {
        // 🔊 18번 사운드 믹서: '알림 / 시스템' 배율 — 음소거·0% 면 재생하지 않는다
        var csc = 1
        try { var raC = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (raC && raC.srv && typeof raC.srv.scale === 'function') csc = raC.srv.scale(player, 'notify') } catch (eRa) {}
        if (!(csc > 0)) return true
        player.playNotifySound(ev, src, soundVolume() * csc, pitch)
        return true
      }
    } catch (e1) {}
    return false
  }

  function reply(ctx, text) {
    var src = null
    try { src = ctx.source } catch (e) { src = null }
    if (src) {
      try {
        var p = src.player
        if (p) { p.tell(text); return }
      } catch (e1) {}
    }
    try { ctx.source.sendSystemMessage(text) } catch (e2) {}
  }

  // holdMs — 이 배너를 보여 줄 시간(ms). 30·20·10초 예고는 2500, 5·4·3·2·1초와 수동 카운트다운은 1000.
  function announceCountdown(server, sec, holdMs) {
    var pitch = soundPitchFor(sec)
    var hold = Number(holdMs)
    if (!(hold > 0)) hold = (sec >= 10) ? PREVIEW_SHOW_MS : STEP_SHOW_MS
    sendBanner(server, {
      kind: 'countdown',
      sec: sec,
      title: countdownTitle(sec),
      sub: countdownSubtitle(),
      sound: pitch > 0 ? pitch : 0,
      holdMs: hold
    })
    if (!(pitch > 0)) return   // 20 · 10초 등에는 소리 없음 (화면 배너만)
    var players = onlinePlayers(server)
    for (var i = 0; i < players.length; i++) {
      try { playCountdownSound(players[i], sec) } catch (e1) {}
    }
  }

  function resultSummary(r) {
    if (!r) return ''
    var kept = []
    if (r.protectedCount > 0) kept.push('귀중품·보호 ' + r.protectedCount)
    if (r.unknownAgeCount > 0) kept.push('나이 확인 불가 ' + r.unknownAgeCount)
    if (r.unknownStackCount > 0) kept.push('내용 확인 불가 ' + r.unknownStackCount)
    if (r.youngCount > 0) kept.push('방금 떨어진 ' + r.youngCount)
    if (r.createCount > 0) kept.push('Create 기계 위 ' + r.createCount)
    if (r.infiniteCount > 0) kept.push('수명 무한 ' + r.infiniteCount)
    var tail = kept.length > 0 ? ' — 남긴 것: ' + kept.join(' · ') : ''
    if (r.removed <= 0) return '정리할 바닥 아이템이 없습니다.' + tail
    var head = '바닥 아이템 ' + r.removed + '개'
    if (r.itemCount > r.removed) head += '(스택 ' + r.itemCount + '개)'
    return head + '를 정리했습니다.' + tail
  }

  function resultMessage(r) {
    if (!r) return Text.gray('[청소] 아직 정리한 적이 없습니다.')
    var summary = resultSummary(r)
    if (r.removed <= 0) return Text.gray('[청소] ' + summary)
    return Text.aqua('[청소] ' + summary)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 엔티티 · 아이템 읽기
  // ══════════════════════════════════════════════════════════════

  // 'EntityType[minecraft:item]' · 'minecraft:item' · 'class_1299[...]' 어느 표기에서도
  // 'minecraft:item' 을 뽑아 낸다 (Life_Server_v4 entityIdOf 와 같은 방식).
  function resIdOf(raw) {
    var lower = String(raw || '').toLowerCase()
    var colon = lower.indexOf(':')
    if (colon < 0) return ''
    var start = colon
    while (start > 0) {
      var ch = lower.charAt(start - 1)
      if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_' || ch === '.' || ch === '-') start--
      else break
    }
    var end = colon + 1
    while (end < lower.length) {
      var c2 = lower.charAt(end)
      if ((c2 >= 'a' && c2 <= 'z') || (c2 >= '0' && c2 <= '9') || c2 === '_' || c2 === '.' || c2 === '-' || c2 === '/') end++
      else break
    }
    return lower.substring(start, end)
  }

  function entityIdOf(e) {
    var raw = ''
    try { raw = String(e.type) } catch (e1) { raw = '' }
    if (!raw) { try { raw = String(e.getType()) } catch (e2) { raw = '' } }
    return resIdOf(raw)
  }

  // 종류 판정은 세 갈래로 확인한다.
  //   ① KubeJS 리맵(entity.type → 'minecraft:item') ② EntityType.ITEM 과 equals ③ ItemEntity instanceof
  //   하나라도 걸리면 아이템, '다른 종류'로 읽혔으면 즉시 제외, 전부 못 읽었으면 false(안 지움).
  var ITEM_TYPE = 0
  function itemType() {
    if (ITEM_TYPE !== 0) return ITEM_TYPE
    try { ITEM_TYPE = Java.loadClass('net.minecraft.world.entity.EntityType').ITEM || false } catch (e) { ITEM_TYPE = false }
    return ITEM_TYPE
  }

  var ITEM_CLS = 0
  function itemEntityClass() {
    if (ITEM_CLS !== 0) return ITEM_CLS
    try { ITEM_CLS = Java.loadClass('net.minecraft.world.entity.item.ItemEntity') || false } catch (e) { ITEM_CLS = false }
    return ITEM_CLS
  }

  function isItemEntity(e) {
    if (!e) return false
    var id = entityIdOf(e)
    if (id === ITEM_ID) return true
    if (id !== '') return false
    var t = itemType()
    if (t) {
      try { if (t.equals(e.getType())) return true } catch (e1) {}
    }
    var c = itemEntityClass()
    if (c) {
      try { if (e instanceof c) return true } catch (e2) {}
    }
    return false
  }

  // 떨어진 아이템의 ItemStack. Java ItemEntity.getItem() → KubeJS .item 순서로 시도.
  function stackOf(e) {
    var st = null
    try { if (typeof e.getItem === 'function') st = e.getItem() } catch (e1) { st = null }
    if (!st) { try { st = e.item } catch (e2) { st = null } }
    return st || null
  }

  function countOf(st) {
    if (!st) return 0
    try { return Math.max(0, Math.floor(Number(st.getCount()))) } catch (e1) {}
    try { return Math.max(0, Math.floor(Number(st.count))) } catch (e2) {}
    return 1
  }

  function isEmptyStack(st) {
    if (!st) return true
    try { if (typeof st.isEmpty === 'function') return !!st.isEmpty() } catch (e1) {}
    try { if (typeof st.isEmptyStack === 'function') return !!st.isEmptyStack() } catch (e2) {}
    return false
  }

  function itemIdOf(st) {
    if (!st) return ''
    try { if (typeof st.getId === 'function') return resIdOf(st.getId()) } catch (e1) {}
    try { if (st.id) return resIdOf(st.id) } catch (e2) {}
    try { return resIdOf(String(st.getItem())) } catch (e3) {}
    return ''
  }

  // Age(틱). 모르면 NaN — 호출측은 NaN 을 '보호'로 다룬다.
  function ageOf(e) {
    try {
      if (typeof e.getAge === 'function') {
        var a = Number(e.getAge())
        if (!isNaN(a)) return Math.floor(a)
      }
    } catch (e1) {}
    try {
      var b = Number(e.age)
      if (!isNaN(b)) return Math.floor(b)
    } catch (e2) {}
    try {
      var nbt = e.nbt
      if (nbt) {
        var c = Number(nbt.getShort('Age'))
        if (!isNaN(c)) return Math.floor(c)
        var d = Number(nbt.getInt('Age'))
        if (!isNaN(d)) return Math.floor(d)
      }
    } catch (e3) {}
    return NaN
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 보호 판정 — 하나라도 걸리면 남긴다
  // ══════════════════════════════════════════════════════════════
  var DC = null   // DataComponents (없으면 false)
  function dataComponents() {
    if (DC !== null) return DC
    try { DC = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e) {
      warnOnce('dc', 'DataComponents 를 읽지 못했습니다 — 컴포넌트 보호는 id 목록만 씁니다: ' + e)
      DC = false
    }
    return DC
  }

  function compOf(name) {
    var d = dataComponents()
    if (!d) return null
    try { return d[name] || null } catch (e) { return null }
  }

  function stackHas(st, name) {
    var c = compOf(name)
    if (!c || !st) return false
    try { return !!st.has(c) } catch (e) { return false }
  }

  // custom_data 가 1개 이상 붙어 있는가 (강화 fsys_* · 각인 · 감정 · 모드 데이터)
  function hasCustomData(st) {
    var c = compOf('CUSTOM_DATA')
    if (!c || !st) return false
    var cd = null
    try { cd = st.get(c) } catch (e) { return false }
    if (!cd) return false
    var tag = null
    try { tag = typeof cd.copyTag === 'function' ? cd.copyTag() : null } catch (e1) { tag = null }
    if (!tag) return true             // 붙어 있는데 내용을 못 읽었다 → 보호
    var n = 0
    try {
      var it = tag.keySet().iterator()
      while (it.hasNext()) { it.next(); n++ }
    } catch (e2) { return true }
    return n > 0
  }

  function looksEnchanted(st) {
    if (!st) return false
    try { if (typeof st.isEnchanted === 'function' && st.isEnchanted()) return true } catch (e1) {}
    try { if (typeof st.hasEnchantments === 'function' && st.hasEnchantments()) return true } catch (e2) {}
    if (stackHas(st, 'ENCHANTMENTS')) return true
    if (stackHas(st, 'STORED_ENCHANTMENTS')) return true
    return false
  }

  function hasContents(st) {
    if (!st) return false
    if (stackHas(st, 'CONTAINER')) return true
    if (stackHas(st, 'BUNDLE_CONTENTS')) return true
    if (stackHas(st, 'BLOCK_ENTITY_DATA')) return true
    return false
  }

  // 보호 이유를 돌려준다 ('' = 보호 아님 → 지워도 됨)
  function protectionOf(st) {
    if (!st) return '스택 없음'
    var id = itemIdOf(st)
    if (id && VALUABLE[id] === 1) return '귀중품'
    if (hasCustomData(st)) return '커스텀 데이터'
    if (looksEnchanted(st)) return '인첸트'
    if (hasContents(st)) return '내용물'
    if (stackHas(st, 'CUSTOM_NAME')) return '이름표'
    return ''
  }

  // ══════════════════════════════════════════════════════════════
  // 5. Create 기계 위 아이템 보호
  //    벨트 · 디포 · 깔때기 등 create 계열 블록의 위/자기 칸에 있는 아이템은
  //    공장이 기다리는 중일 수 있으므로 남긴다. 확인이 안 되면 남긴다.
  // ══════════════════════════════════════════════════════════════
  var BLOCK_REG = null   // BuiltInRegistries (없으면 false)
  function blockRegistry() {
    if (BLOCK_REG !== null) return BLOCK_REG
    try { BLOCK_REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (e) {
      warnOnce('blockReg', '블록 레지스트리를 읽지 못했습니다 — Create 기계 위 보호를 끕니다: ' + e)
      BLOCK_REG = false
    }
    return BLOCK_REG
  }

  function blockIdOf(level, pos) {
    var state = null
    try { state = level.getBlockState(pos) } catch (e1) { return null }
    if (!state) return null
    var block = null
    try { block = state.getBlock() } catch (e2) { block = null }
    if (!block) return null
    var reg = blockRegistry()
    if (reg) {
      try {
        var key = reg.BLOCK.getKey(block)
        var id = resIdOf(String(key))
        if (id) return id
      } catch (e3) {}
    }
    var raw = ''
    try { raw = String(block) } catch (e4) { raw = '' }
    var fallback = resIdOf(raw)
    if (!fallback) warnOnce('blockId', '블록 id 를 읽지 못했습니다 — 그 자리 아이템은 남깁니다')
    return fallback
  }

  function isCreateBlockId(id) {
    if (!id) return false
    var colon = id.indexOf(':')
    var ns = colon >= 0 ? id.substring(0, colon) : id
    return ns.indexOf('create') === 0
  }

  // true = Create 기계 위(또는 확인 불가) → 남긴다
  function onCreateMachine(level, e) {
    var reg = blockRegistry()
    if (!reg) return true                  // 확인 수단이 없으면 지우지 않는다
    var pos = null
    try { pos = e.blockPosition() } catch (e1) { pos = null }
    if (!pos) return true
    for (var d = 0; d < 2; d++) {
      var p = null
      try { p = d === 0 ? pos : pos.below() } catch (e2) { return true }
      if (!p) continue
      var id = blockIdOf(level, p)
      if (!id) return true                 // 블록을 못 읽었거나 id 불명 → 보호
      if (isCreateBlockId(id)) return true
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 엔티티 모으기 · 지우기
  // ══════════════════════════════════════════════════════════════
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }

  function levelsOf(server) {
    var out = []
    if (!server) return out
    try {
      var all = server.getAllLevels()
      if (all) { collectInto(all, out); if (out.length > 0) return out }
    } catch (e1) {}
    try { collectInto(server.levels, out) } catch (e2) {}
    return out
  }

  function entitiesOf(level) {
    var out = []
    if (!level) return out
    try {
      var all = level.getAllEntities()
      if (all) { collectInto(all, out); return out }
    } catch (e1) {}
    try {
      var getter = level.getEntities()
      if (getter) {
        var all2 = null
        try { all2 = typeof getter.getAll === 'function' ? getter.getAll() : null } catch (e2) { all2 = null }
        if (all2) { collectInto(all2, out); return out }
      }
    } catch (e3) {}
    try { if (level.entities) collectInto(level.entities, out) } catch (e4) {}
    return out
  }

  // 지웠으면 true. isRemoved() 가 있으면 꼭 확인한다.
  var REMOVAL = 0
  function removalReason() {
    if (REMOVAL !== 0) return REMOVAL
    try { REMOVAL = Java.loadClass('net.minecraft.world.entity.Entity$RemovalReason').DISCARDED || false } catch (e) { REMOVAL = false }
    return REMOVAL
  }

  function discardEntity(e) {
    var called = false
    try {
      if (typeof e.discard === 'function') { e.discard(); called = true }
    } catch (e1) { called = false }
    if (!called) {
      var rr = removalReason()
      try {
        if (rr) { e.remove(rr); called = true } else { e.remove('discarded'); called = true }
      } catch (e2) { called = false }
    }
    if (!called) return false
    try {
      if (typeof e.isRemoved === 'function') return !!e.isRemoved()
    } catch (e3) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 한 번 훑기
  // ══════════════════════════════════════════════════════════════
  function sweep(server) {
    var r = {
      removed: 0, itemCount: 0, protectedCount: 0, youngCount: 0,
      createCount: 0, infiniteCount: 0, unknownAgeCount: 0, unknownStackCount: 0,
      scanned: 0, levels: 0, errors: 0
    }
    var levels = levelsOf(server)
    r.levels = levels.length
    for (var li = 0; li < levels.length; li++) {
      var level = levels[li]
      if (!level) continue
      var entities = []
      try { entities = entitiesOf(level) } catch (eLv) {
        r.errors++
        warnOnce('level' + li, '레벨 엔티티 목록을 읽지 못했습니다: ' + eLv)
        continue
      }
      for (var i = 0; i < entities.length; i++) {
        var e = entities[i]
        if (!e) continue
        if (!isItemEntity(e)) continue               // ← 몹·액자·배·수레·투사체 등 전부 여기서 빠진다
        r.scanned++
        try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eRm) {}

        var st = stackOf(e)
        if (!st) { r.unknownStackCount++; continue }  // 스택을 못 읽었다 → 잃을 수 있으니 남긴다
        if (isEmptyStack(st)) {
          // 잃을 것이 없는 빈 아이템 엔티티 — 나이와 상관없이 정리
          if (discardEntity(e)) r.removed++
          continue
        }

        var age = ageOf(e)
        if (isNaN(age)) { r.unknownAgeCount++; continue }
        if (age < 0) { r.infiniteCount++; continue }
        if (age < MIN_AGE_TICKS) { r.youngCount++; continue }

        if (protectionOf(st)) { r.protectedCount++; continue }
        if (onCreateMachine(level, e)) { r.createCount++; continue }

        var count = countOf(st)
        if (discardEntity(e)) {
          r.removed++
          r.itemCount += count > 0 ? count : 1
        }
      }
    }
    return r
  }

  function sweepAndReport(server, actor) {
    var r = null
    try {
      r = sweep(server)
    } catch (e) {
      warn('정리 중 오류: ' + e)
      // 오류 안내도 채팅 방송 대신 배너로 띄운다.
      sendBanner(server, { kind: 'error', sec: 0, title: errorTitle(), sub: errorSubtitle() })
      if (actor) {
        try { reply(actor, Text.red('[청소] 정리 중 오류가 났습니다. 서버 로그를 확인해 주세요.')) } catch (eA) {}
      }
      return null
    }
    S.last = r
    try {
      console.info('[청소] 정리 ' + r.removed + '개(스택 ' + r.itemCount + ') · 보호 ' + r.protectedCount +
        ' · 방금 ' + r.youngCount + ' · Create ' + r.createCount + ' · 무한수명 ' + r.infiniteCount +
        ' · 나이 불명 ' + r.unknownAgeCount + ' · 스택 불명 ' + r.unknownStackCount +
        ' · 레벨 ' + r.levels + ' · 오류 ' + r.errors)
    } catch (e2) {}
    var summary = resultSummary(r)
    // 완료 배너 — 접속자 전원에게 (채팅 방송은 하지 않는다)
    sendBanner(server, { kind: 'done', sec: 0, title: doneTitle(), sub: summary })
    // OP 명령(/청소 · /청소 지금)으로 돌렸을 때만 명령 실행자에게 응답 (콘솔 포함)
    if (actor) {
      try { reply(actor, resultMessage(r)) } catch (eA) {}
    }
    return r
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 틱 — 카운트다운과 주기
  // ══════════════════════════════════════════════════════════════
  ServerEvents.tick(function (event) {
    try {
      var server = null
      try { server = event.server } catch (eS) { server = null }
      if (!server) return
      S.server = server
      loadSettings(server)

      // 수동 카운트다운 (/청소 시작) — 자동 청소가 꺼져 있어도 OP 가 부른 것이므로 돈다
      if (S.manual > 0) {
        S.manual--
        if (S.manual > 0 && S.manual % TPS === 0) {
          announceCountdown(server, Math.ceil(S.manual / TPS), STEP_SHOW_MS)
        }
        if (S.manual <= 0) {
          S.manual = 0
          sweepAndReport(server, null)
        }
        return
      }

      if (!S.enabled) {
        S.elapsed = 0
        return
      }

      S.elapsed++
      var total = intervalTicks()

      // 예고 — 주기 안에 들어가는 초만 사용한다.
      // 30 · 20 · 10초는 2.5초짜리 예고 1회, 5 · 4 · 3 · 2 · 1초는 1초씩 이어지는 카운트다운.
      for (var i = 0; i < WARN_SEC.length; i++) {
        var sec = WARN_SEC[i]
        var at = total - sec * TPS
        if (at > 0 && S.elapsed === at) {
          announceCountdown(server, sec, sec >= 10 ? PREVIEW_SHOW_MS : STEP_SHOW_MS)
        }
      }

      if (S.elapsed >= total) {
        S.elapsed = 0
        sweepAndReport(server, null)
      }
    } catch (e) {
      if (!S.errorLogged) {
        S.errorLogged = true
        warn('틱 처리 오류 (이후 로그 생략): ' + e)
      }
      S.elapsed = 0
    }
  })

  ServerEvents.loaded(function (event) {
    try {
      var server = null
      try { server = event.server } catch (eS) { server = null }
      if (server) S.server = server
      loadSettings(server)
      try {
        console.info('[청소] 자동 청소 ' + (S.enabled ? '켜짐' : '꺼짐') + ' · 주기 ' + S.intervalMin +
          '분 · 보호 ' + (MIN_AGE_TICKS / TPS) + '초 이내/귀중품/강화·각인/Create 기계 위')
      } catch (e1) {}
    } catch (e2) {
      warn('시작 로그 실패: ' + e2)
    }
  })

  // ══════════════════════════════════════════════════════════════
  // 9. OP 명령
  // ══════════════════════════════════════════════════════════════
  function isOp(source) {
    try { return !!source.hasPermission(OP_LEVEL) } catch (e) {}
    return false
  }

  function serverOf(ctx) {
    var server = null
    try { server = ctx.source.server } catch (e1) { server = null }
    if (!server) server = S.server
    return server
  }

  function statusText(server) {
    var total = intervalTicks()
    var left = total - S.elapsed
    if (left < 0) left = 0
    var mm = Math.floor(left / TICKS_PER_MIN)
    var ss = Math.floor((left % TICKS_PER_MIN) / TPS)
    var next = mm > 0 ? (mm + '분 ' + ss + '초') : (ss + '초')
    var line = '[청소] ' + (S.enabled ? '켜짐' : '꺼짐') + ' · 주기 ' + (S.intervalMin > 0 ? S.intervalMin : DEFAULT_INTERVAL_MIN) + '분' +
      ' · 다음 청소까지 ' + (S.enabled ? next : '—') +
      ' · 보호: ' + (MIN_AGE_TICKS / TPS) + '초 이내 · 귀중품 · 강화/각인/감정 · 컨테이너 · 이름표 · Create 기계 위'
    if (S.manual > 0) line += ' · 수동 카운트다운 ' + Math.ceil(S.manual / TPS) + '초'
    if (S.last) line += ' · 최근 정리 ' + S.last.removed + '개(보호 ' + S.last.protectedCount + ')'
    return Text.gold(line)
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    var IArg = null
    try { IArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (eI) { IArg = null }
    if (!IArg) warnOnce('iarg', 'IntegerArgumentType 을 읽지 못했습니다 — 초/분 인자 없이 등록합니다.')

    function setEnabled(ctx, value) {
      var server = serverOf(ctx)
      loadSettings(server)
      S.enabled = !!value
      S.elapsed = 0
      S.manual = 0
      saveSettings(server)
      reply(ctx, Text.gold('[청소] 자동 청소를 ' + (S.enabled ? '켰습니다. ' + S.intervalMin + '분마다 정리합니다.' : '껐습니다.') ))
      return 1
    }

    function setInterval(ctx, minutes) {
      var server = serverOf(ctx)
      loadSettings(server)
      var m = clampInt(minutes, MIN_INTERVAL_MIN, MAX_INTERVAL_MIN)
      S.intervalMin = m
      S.elapsed = 0
      saveSettings(server)
      reply(ctx, Text.gold('[청소] 주기를 ' + m + '분으로 바꿨습니다. 다음 청소까지 ' + m + '분입니다.'))
      return 1
    }

    function runNow(ctx) {
      var server = serverOf(ctx)
      if (!server) { reply(ctx, Text.red('[청소] 서버를 찾지 못했습니다.')); return 0 }
      loadSettings(server)
      sweepAndReport(server, ctx)
      return 1
    }

    function runCountdown(ctx, sec) {
      var server = serverOf(ctx)
      if (!server) { reply(ctx, Text.red('[청소] 서버를 찾지 못했습니다.')); return 0 }
      loadSettings(server)
      if (!S.enabled) {
        reply(ctx, Text.gray('[청소] 자동 청소가 꺼져 있습니다 — 카운트다운만 하고 정리합니다.'))
      }
      var s = clampInt(sec, 3, 60)
      S.manual = s * TPS
      announceCountdown(server, s, STEP_SHOW_MS)
      reply(ctx, Text.gold('[청소] ' + s + '초 뒤 정리합니다.'))
      return 1
    }

    function buildRoot(name, start, status, on, off, interval, now) {
      var root = C.literal(name)
      root.requires(function (source) { return isOp(source) })
      root.executes(function (ctx) { return runNow(ctx) })
      root.then(C.literal(now).executes(function (ctx) { return runNow(ctx) }))

      var startNode = C.literal(start)
      startNode.executes(function (ctx) { return runCountdown(ctx, DEFAULT_MANUAL_SEC) })
      if (IArg) {
        startNode.then(C.argument('seconds', IArg.integer(3, 60)).executes(function (ctx) {
          var sec = DEFAULT_MANUAL_SEC
          try { sec = IArg.getInteger(ctx, 'seconds') } catch (e) { sec = DEFAULT_MANUAL_SEC }
          return runCountdown(ctx, sec)
        }))
      }
      root.then(startNode)

      root.then(C.literal(status).executes(function (ctx) {
        var server = serverOf(ctx)
        if (server) loadSettings(server)
        reply(ctx, statusText(server))
        return 1
      }))
      root.then(C.literal(on).executes(function (ctx) { return setEnabled(ctx, true) }))
      root.then(C.literal(off).executes(function (ctx) { return setEnabled(ctx, false) }))

      if (IArg) {
        root.then(C.literal(interval).then(C.argument('minutes', IArg.integer(MIN_INTERVAL_MIN, MAX_INTERVAL_MIN)).executes(function (ctx) {
          var m = DEFAULT_INTERVAL_MIN
          try { m = IArg.getInteger(ctx, 'minutes') } catch (e) { m = DEFAULT_INTERVAL_MIN }
          return setInterval(ctx, m)
        })))
      }
      return root
    }

    event.register(buildRoot('청소', '시작', '상태', '켜기', '끄기', '주기', '지금'))
    event.register(buildRoot('clearlag', 'start', 'status', 'on', 'off', 'interval', 'now'))
  })
})()
