// kubejs/startup_scripts/ServerMonitor_Shared_v1.js
// 📡 서버 모니터 HTTP API — 공용 그릇 (v1 · 2026-12-26)
//
//   · server_scripts/ServerMonitor_Server_v1.js 만 사용한다.
//     이 파일은 빈 객체 하나만 만들 뿐 화면·이벤트·클라이언트 동작에 아무 영향이 없다.
//   · 서버 스크립트의 `global` 은 새 키를 만들 수 없어(startup 전용) 이 키를 쓴다.
//   · /reload 로 서버 스크립트만 다시 읽을 때도 이 객체는 살아남는다 —
//     실행 중이던 HTTP 서버 핸들(http)을 여기 두었다가 새 로드가 먼저 stop() 하고
//     같은 포트에 다시 바인딩한다. 채팅 이력(chat)·마지막 id(lastId)·첫 접속 시각(joined)도
//     여기 보관해 /reload 뒤에도 id 가 이어지고 최근 로그가 사라지지 않는다.
//   · outQueue · lastSendRef 는 POST /api/chat 발송 큐(HTTP 스레드 → 메인 틱)와
//     마지막 발송 시각(rate limit) — /reload 때 아직 방송되지 않은 메시지도 이어진다.
//   · startup 파일이라 바꾸면 게임(서버) "재시작" 이 필요하다.
global.ServerMonitorShared = {
  http: null,        // 실행 중인 HTTP 서버 인스턴스 (reload 때 stop 용)
  chat: null,        // java.util.List — 채팅/입퇴장 JSON 조각 링 버퍼
  lastId: 0,         // 마지막 메시지 id
  joined: {},        // uuid -> 접속 시각(ms)
  outQueue: null,    // java.util.concurrent.ConcurrentLinkedQueue — 모니터 채팅 발송 대기열
  lastSendRef: null  // java.util.concurrent.atomic.AtomicLong — 마지막 발송 시각(ms)
}
