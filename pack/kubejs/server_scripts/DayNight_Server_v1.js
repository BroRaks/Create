// kubejs/server_scripts/DayNight_Server_v1.js
// 🌗 낮 15분 · 밤 5분 — 오버월드 시간 흐름 조절 (서버 전용)
//
// ── 목표 ────────────────────────────────────────────────────────
//   바닐라는 낮(0~12000틱) 10분 + 밤(12000~24000틱) 10분.
//   이 스크립트는 낮을 15분, 밤을 5분으로 바꾼다. 하루 전체는 20분 그대로.
//
// ── 방식 ────────────────────────────────────────────────────────
//   바닐라 시간 흐름(doDaylightCycle)은 그대로 두고, 매 서버 틱마다
//   오버월드 dayTime 을 읽어 조금씩 보정한다.
//     · 낮: 바닐라가 +1 하는 틱 3번 중 1번을 -1 로 되돌린다 → 순증가 2/3틱
//           12000틱 ÷ (2/3) = 18000 실제 틱 = 15분
//     · 밤: 매 틱 +1 을 더한다 → 순증가 2틱
//           12000틱 ÷ 2 = 6000 실제 틱 = 5분
//   보정은 정수 틱 단위라 누적 오차가 없다 (낮 카운터는 구간이 바뀔 때 리셋).
//   setDayTime 에는 '총 dayTime'(일수 포함)을 그대로 넣으므로 날짜·달 위상이
//   깨지지 않는다. 오버월드만 건드리고 네더·엔드는 손대지 않는다.
//
// ── 충돌 방지 ───────────────────────────────────────────────────
//   직전 관측값과 비교해 변화량이 정확히 +1 인 틱만 '정상 흐름'으로 보고 보정한다.
//     · doDaylightCycle 꺼짐 → 변화량 0 → 보정 안 함 (시간 그대로 멈춤)
//     · 수면 스킵 · /time set/add · 시간 역행 → 변화량 ≠ +1 → 그 틱은 보정 없이
//       새 시간에 재동기화만 하고, 다음 틱부터 정상 보정 재개
//   날씨는 건드리지 않는다 (수면으로 날씨가 맑아지는 바닐라 동작도 그대로).
//
// ── 명령 (OP 전용) ──────────────────────────────────────────────
//   /낮밤            상태 확인 (켜짐/꺼짐, 현재 시각, 구간, 비율)
//   /낮밤 켜기       켜기 (서버 재시작해도 유지 — persistentData 저장)
//   /낮밤 끄기       끄기 (바닐라 10분/10분으로 복귀)
//   /daynight ...    영문 별칭 (on/off/status 도 가능)

;(function () {
  'use strict'

  var DAY_END = 12000        // 낮 구간: 0 ~ 11999, 밤 구간: 12000 ~ 23999
  var DAY_LENGTH = 24000
  var ENABLED_KEY = 'daynight_enabled'
  var OP_LEVEL = 2

  var enabled = null         // null = 아직 persistentData 에서 안 읽음
  var serverRef = null
  var overworld = null
  var lastTotal = null       // 직전 틱에 관측/보정한 총 dayTime
  var phase = null           // 'day' | 'night'
  var dayCounter = 0         // 낮 구간에서 센 정상 틱 수 (3틱마다 1 되돌림)
  var errorLogged = false

  function warn(msg) {
    try { console.warn('[낮밤] ' + msg) } catch (e) {}
  }

  function loadEnabled(server) {
    if (enabled !== null) return enabled
    enabled = true // 기본값: 켜짐
    try {
      var v = String(server.persistentData.getString(ENABLED_KEY) || '')
      if (v === '0') enabled = false
    } catch (e) { warn('설정 읽기 실패, 켜짐으로 동작: ' + e) }
    return enabled
  }

  function saveEnabled(server) {
    try {
      server.persistentData.putString(ENABLED_KEY, enabled ? '1' : '0')
    } catch (e) { warn('설정 저장 실패: ' + e) }
  }

  function timeOfDay(total) {
    var t = total % DAY_LENGTH
    return t < 0 ? t + DAY_LENGTH : t
  }

  ServerEvents.tick(function (event) {
    try {
      var server = event.server
      if (!server) return
      serverRef = server
      if (!loadEnabled(server)) { lastTotal = null; phase = null; return }
      if (!overworld) overworld = server.overworld()
      if (!overworld) return

      var total = Number(overworld.getDayTime())
      if (!isFinite(total)) return

      if (lastTotal === null) { lastTotal = total; return }

      var delta = total - lastTotal
      if (delta === 0) return // doDaylightCycle 꺼짐 등 — 시간 멈춤, 보정 없음
      if (delta !== 1) {
        // 수면 스킵 · /time 명령 · 역행 등 점프 — 재동기화만 하고 보정 안 함
        lastTotal = total
        phase = null
        dayCounter = 0
        return
      }

      var tod = timeOfDay(total)
      var ph = tod < DAY_END ? 'day' : 'night'
      if (ph !== phase) { phase = ph; dayCounter = 0 }

      if (ph === 'day') {
        dayCounter++
        if (dayCounter % 3 === 0) {
          overworld.setDayTime(total - 1)
          lastTotal = total - 1
        } else {
          lastTotal = total
        }
      } else {
        overworld.setDayTime(total + 1)
        lastTotal = total + 1
      }
    } catch (e) {
      if (!errorLogged) { errorLogged = true; warn('틱 처리 오류 (이후 로그 생략): ' + e) }
      lastTotal = null
      phase = null
    }
  })

  // ── OP 명령 ───────────────────────────────────────────────────
  function isOp(source) {
    try { return source.hasPermission(OP_LEVEL) } catch (e) {}
    return false
  }

  function reply(ctx, text) {
    var src = null
    try { src = ctx.source } catch (e) {}
    if (src) {
      try {
        var p = src.player
        if (p) { p.tell(Text.of(text)); return }
      } catch (e1) {}
      try { src.sendSuccess(Text.of(text), false) } catch (e2) {}
      try { console.log(text) } catch (e3) {}
      return
    }
    try { console.log(text) } catch (e3) {}
  }

  function statusText(server) {
    var on = loadEnabled(server)
    var tod = -1
    var cycle = '?'
    try {
      var ow = server.overworld()
      tod = timeOfDay(Number(ow.getDayTime()))
      var GR = Java.loadClass('net.minecraft.world.level.GameRules')
      cycle = ow.getGameRules().getBoolean(GR.RULE_DAYLIGHT) ? '켜짐' : '꺼짐'
    } catch (e) {}
    var ph = tod < 0 ? '?' : (tod < DAY_END ? '낮' : '밤')
    return '[낮밤] ' + (on ? '켜짐' : '꺼짐') +
      ' · 낮 15분 / 밤 5분' +
      ' · 현재 ' + ph + ' (' + tod + '틱)' +
      ' · doDaylightCycle ' + cycle
  }

  function setEnabled(ctx, value) {
    var server = null
    try { server = ctx.source.server } catch (e) {}
    if (!server) server = serverRef
    loadEnabled(server)
    enabled = value
    lastTotal = null // 다음 틱에 재동기화
    phase = null
    dayCounter = 0
    saveEnabled(server)
    reply(ctx, '[낮밤] ' + (value ? '켰습니다. 낮 15분 / 밤 5분으로 흐릅니다.' : '껐습니다. 바닐라 낮 10분 / 밤 10분으로 돌아갑니다.'))
    return 1
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands

    function buildRoot(name, onWord, offWord, statusWord) {
      var root = C.literal(name)
      root.requires(function (source) { return isOp(source) })
      root.executes(function (ctx) {
        var server = null
        try { server = ctx.source.server } catch (e) {}
        reply(ctx, statusText(server || serverRef))
        return 1
      })
      root.then(C.literal(onWord).executes(function (ctx) { return setEnabled(ctx, true) }))
      root.then(C.literal(offWord).executes(function (ctx) { return setEnabled(ctx, false) }))
      root.then(C.literal(statusWord).executes(function (ctx) {
        var server = null
        try { server = ctx.source.server } catch (e) {}
        reply(ctx, statusText(server || serverRef))
        return 1
      }))
      return root
    }

    event.register(buildRoot('낮밤', '켜기', '끄기', '상태'))
    event.register(buildRoot('daynight', 'on', 'off', 'status'))
  })
})()
