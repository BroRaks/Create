// kubejs/server_scripts/EconAudit_Server_v1.js
// 🧾 경제 감사 로그 — 서버 (v1 · 2026-12-22)
//   필요: kubejs/startup_scripts/EconAudit_Shared_v1.js (global.EconAudit)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 상점/거래소/우편/강화/각인 서버가 거래가 끝난 뒤 EconAudit.log()를
//     부르면, 거래 ID·KST 시각·플레이어·상대·아이템/수량·금액·전후 잔액을
//     날짜별 파일에 한 줄로 덧붙인다. 돈/아이템 이동에는 관여하지 않는다.
//   · 파일: <서버 폴더>/logs/economy-audit/YYYY-MM-DD.log (KST 날짜 기준)
//     형식 예:
//     tx=EA20261222-213015-0007-a1b2|time=2026-12-22 21:30:15 KST|kind=shop_buy|
//     player=홍길동|uuid=...|counterparty=상점|item=minecraft:diamond|count=3|
//     amount=-3840|balanceBefore=10000|balanceAfter=6160|ref=|note=
//     amount 부호: 플레이어 기준 +받음 / -냄. 잔액 미확인 = -1.
//   · 보관/회전: 90일. 날짜가 바뀐 뒤 첫 기록 때, 같은 폴더 안에서
//     이름이 YYYY-MM-DD.log 인 파일 중 90일보다 오래된 것만 지운다.
//     그 밖의 파일·폴더는 절대 건드리지 않는다.
//   · 파일 쓰기가 실패하면 같은 줄을 서버 콘솔(console.info)에 남긴다.
//   · 문자열은 배열 join 으로 만든다 (char 누적 금지 규칙).
//
// ── 파일 쓰기 방식 (2026-12-22 QA 수정) ──────────────────────────
//   · java.io.File/FileOutputStream/OutputStreamWriter 와 java.nio.* 는
//     KubeJS 클래스 필터(- java.io, - java.nio)에 차단돼 파일이 안 생겼다.
//     클래스 필터는 모드 jar 안 kubejs.classfilter.txt/플러그인으로만
//     정해지고 kubejs/config 로는 열 수 없어, 필터는 건드리지 않는다.
//   · 대신 마인크래프트 동봉 라이브러리 commons-io 의 FileUtils 를 쓴다
//     (필터 차단 목록에 없어 지금도 허용됨 · 필터 확장 없음).
//     JsonIO 는 JSON 전체 덮어쓰기만 돼 한 줄 덧붙이기/날짜 파일
//     목록·삭제가 안 되므로 로그 파일에는 쓰지 않는다.
//   · FileUtils.getFile 은 오버로드가 겹쳐 Rhino 가 모호하다고 거부하므로
//     시그니처를 명시해 부른다: getFile(java.lang.String[]).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var EA = (typeof global !== 'undefined' && global) ? global.EconAudit : null
  if (!EA) {
    console.error('[경제로그] kubejs/startup_scripts/EconAudit_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[경제로그]'
  var LOG_DIR = String(EA.LOG_DIR || 'logs/economy-audit')
  var KEEP_DAYS = Math.max(1, Math.floor(Number(EA.KEEP_DAYS) || 90))
  var KST_OFFSET_MS = 9 * 60 * 60 * 1000

  var seq = 0
  var lastRotateDay = ''
  var warned = {}

  function warnOnce(key, err) {
    if (warned[key]) return
    warned[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function p2(n) { return (n < 10 ? '0' : '') + n }
  function p4(n) {
    var s = String(n)
    while (s.length < 4) s = '0' + s
    return s
  }
  // KST 벽시계 부품 (서버 시간대와 무관하게 UTC+9 고정)
  function kstParts(ms) {
    var d = new Date(Number(ms) + KST_OFFSET_MS)
    return {
      y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, da: d.getUTCDate(),
      h: d.getUTCHours(), mi: d.getUTCMinutes(), se: d.getUTCSeconds()
    }
  }
  function dayKeyOf(ms) {
    var k = kstParts(ms)
    return [p4(k.y), '-', p2(k.mo), '-', p2(k.da)].join('')
  }
  function stampOf(ms) {
    var k = kstParts(ms)
    return [p4(k.y), '-', p2(k.mo), '-', p2(k.da), ' ', p2(k.h), ':', p2(k.mi), ':', p2(k.se), ' KST'].join('')
  }
  function clean(v, maxLen) {
    var s = String(v === undefined || v === null ? '' : v)
    s = s.replace(/[|\r\n]/g, ' ')
    var cap = Math.max(8, Math.floor(Number(maxLen) || 120))
    if (s.length > cap) s = s.substring(0, cap)
    return s
  }
  function numOr(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? Math.floor(n) : defVal
  }
  function newTxId(ms) {
    seq++
    var k = kstParts(ms)
    var rnd = Math.floor(Math.random() * 65536)
    var rndHex = rnd.toString(16)
    while (rndHex.length < 4) rndHex = '0' + rndHex
    var seqText = String(seq)
    while (seqText.length < 4) seqText = '0' + seqText
    return ['EA', p4(k.y), p2(k.mo), p2(k.da), '-', p2(k.h), p2(k.mi), p2(k.se),
      '-', seqText, '-', rndHex].join('')
  }

  // ── 파일 쓰기 (UTF-8 덧붙이기) ──────────────────────────────────
  // commons-io FileUtils (위 머리말 참조). 못 불러오면 콘솔 폴백만 된다.
  var FileUtilsCls = null
  var TrueFileFilterCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eFU) { FileUtilsCls = null }
  try {
    TrueFileFilterCls = Java.loadClass('org.apache.commons.io.filefilter.TrueFileFilter')
  } catch (eTF) { TrueFileFilterCls = null }

  // LOG_DIR('logs/economy-audit') + 파일명을 경로 조각 배열로 만든다
  function pathParts(fileName) {
    var parts = LOG_DIR.split('/')
    if (fileName) parts.push(fileName)
    return parts
  }
  function fileOf(parts) {
    // 오버로드 모호성 때문에 시그니처 명시 (getFile(String...) 확정)
    return FileUtilsCls['getFile(java.lang.String[])'](parts)
  }

  function appendLine(dayKey, line) {
    if (!FileUtilsCls) return false
    try {
      var dir = fileOf(pathParts(null))
      if (!dir.exists()) FileUtilsCls.forceMkdir(dir)
      var file = fileOf(pathParts(dayKey + '.log'))
      FileUtilsCls.writeStringToFile(file, line + '\n', 'UTF-8', true)
      return true
    } catch (e) {
      warnOnce('append', e)
      return false
    }
  }

  // 보관 회전 — 날짜가 바뀐 뒤 첫 기록 때 한 번만. 같은 폴더의
  // YYYY-MM-DD.log 중 KEEP_DAYS 보다 오래된 파일만 지운다.
  function rotateIfNeeded(nowMs, todayKey) {
    if (lastRotateDay === todayKey) return
    lastRotateDay = todayKey
    if (!FileUtilsCls || !TrueFileFilterCls) return
    try {
      var dir = fileOf(pathParts(null))
      if (!dir.exists()) return
      var cutoffKey = dayKeyOf(nowMs - KEEP_DAYS * 86400000)
      // 같은 폴더의 파일만 (하위 폴더로 내려가지 않음)
      var files = FileUtilsCls.listFiles(dir, TrueFileFilterCls.INSTANCE, null)
      if (!files) return
      var removed = 0
      var it = files.iterator()
      while (it.hasNext()) {
        var one = it.next()
        var name = ''
        try { name = String(one.getName()) } catch (eN) { continue }
        if (!/^\d{4}-\d{2}-\d{2}\.log$/.test(name)) continue
        var fileDay = name.substring(0, 10)
        if (fileDay < cutoffKey) {
          try {
            if (one.isFile() && FileUtilsCls.deleteQuietly(one)) removed++
          } catch (eD) {}
        }
      }
      if (removed > 0) {
        try { console.info(TAG + ' ' + KEEP_DAYS + '일 지난 감사 로그 ' + removed + '개 정리 (' + LOG_DIR + ')') } catch (eL) {}
      }
    } catch (e) {
      warnOnce('rotate', e)
    }
  }

  function log(entry) {
    var e = entry || {}
    var now = Date.now()
    var tx = newTxId(now)
    var parts = [
      'tx=' + tx,
      'time=' + stampOf(now),
      'kind=' + clean(e.kind, 40),
      'player=' + clean(e.player, 60),
      'uuid=' + clean(e.uuid, 40),
      'counterparty=' + clean(e.counterparty, 60),
      'item=' + clean(e.item, 160),
      'count=' + numOr(e.count, 0),
      'amount=' + numOr(e.amount, 0),
      'balanceBefore=' + numOr(e.balanceBefore, -1),
      'balanceAfter=' + numOr(e.balanceAfter, -1),
      'ref=' + clean(e.ref, 80),
      'note=' + clean(e.note, 200)
    ]
    var line = parts.join('|')
    var todayKey = dayKeyOf(now)
    rotateIfNeeded(now, todayKey)
    if (!appendLine(todayKey, line)) {
      // 파일을 못 쓰면 콘솔(latest.log)에라도 남긴다 — 거래는 막지 않는다
      try { console.info(TAG + ' ' + line) } catch (eLog) {}
    }
    return tx
  }

  try {
    EA.srv.log = function (entry) { return log(entry) }
    EA.srv.debug = {
      dayKeyOf: dayKeyOf,
      stampOf: stampOf,
      logDir: function () { return LOG_DIR },
      keepDays: function () { return KEEP_DAYS }
    }
  } catch (eCli) {
    console.error(TAG + ' 다리 연결 실패: ' + eCli)
  }

  if (!FileUtilsCls) {
    console.error(TAG + ' commons-io FileUtils 를 불러오지 못해 파일 기록 불가 — 콘솔 폴백만 됩니다.')
  }
  console.info(TAG + ' 준비 완료 — ' + LOG_DIR + '/YYYY-MM-DD.log · 보관 ' + KEEP_DAYS + '일'
    + ' · 파일쓰기 ' + (FileUtilsCls ? '가능' : '불가(콘솔 폴백)'))
})()
