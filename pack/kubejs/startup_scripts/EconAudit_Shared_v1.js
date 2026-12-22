// kubejs/startup_scripts/EconAudit_Shared_v1.js
// 🧾 경제 감사 로그 — 공용 정의 (v1 · 2026-12-22)
//
//   사용자 요청: "경제 감사 로그" (거래 ID + 전후 잔액 + 아이템/수량 +
//                플레이어 + KST 시각 · 날짜별 서버 로그 파일)
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · 기록만 추가한다. 돈/아이템 이동 로직은 전혀 바꾸지 않는다.
//     로그 기록이 실패해도 거래는 그대로 진행된다 (서버 콘솔로 폴백).
//   · 기록 대상:
//       상점 구매/장바구니 구매/판매/전부판매
//       거래소 주문 등록/체결/취소/만료 (관리자 취소 포함)
//       우편 발송(일반/시스템/관리자)/수령
//       강화 비용/수리 비용/각인 비용/각인 칸 비우기 비용
//     범위 밖(기록 안 함): 출석 보상 · 플레이어 간 직접 거래(Trade) ·
//       감정 비용 · 관리자 지급/백업 복원 등 운영 조작.
//   · 파일: 서버 폴더 logs/economy-audit/YYYY-MM-DD.log (KST 날짜)
//     한 줄 = 한 거래, '|' 구분 key=value. 보관 90일, 그보다 오래된
//     같은 폴더의 날짜 로그 파일만 자동 삭제한다 (다른 파일은 안 건드림).
//   · 잔액을 못 읽은 경우 balanceBefore/After = -1 로 적는다.
//   · OP 조회 명령은 이번 범위에 넣지 않았다 — 파일로 직접 확인한다.
//
//   startup 파일이라 바꾸면 게임 "재시작" 필요.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.EconAudit = (function () {
  var VERSION = 1
  var LOG_DIR = 'logs/economy-audit'
  var KEEP_DAYS = 90

  // 서버 다리 그릇 — EconAudit_Server_v1.js 가 채운다 (log)
  var srv = {}

  // entry: { kind, player, uuid, counterparty, item, count, amount,
  //          balanceBefore, balanceAfter, note, ref }
  // 반환: 거래 ID 문자열 (기록 실패 시 '')
  function log(entry) {
    if (srv && typeof srv.log === 'function') {
      try { return String(srv.log(entry || {}) || '') } catch (e) { return '' }
    }
    return ''
  }

  return {
    VERSION: VERSION,
    LOG_DIR: LOG_DIR,
    KEEP_DAYS: KEEP_DAYS,
    log: log,
    srv: srv
  }
})()
