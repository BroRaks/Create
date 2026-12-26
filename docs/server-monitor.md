# 📡 서버 모니터 HTTP API (v1 · 2026-12-26)

폰(피클 미니앱 `app.py`)이 **실시간 접속자 목록**과 **채팅/입퇴장 로그**를 읽고(GET),
**채팅 메시지를 게임 안 전체 채팅으로 보낸다**(`POST /api/chat`).
새 모드·jar 없이 KubeJS만으로 동작한다.

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/ServerMonitor_Shared_v1.js` | `global.ServerMonitorShared` 빈 그릇 — `/reload` 생존용 HTTP 핸들·채팅 버퍼·lastId·접속 시각·발송 큐(`outQueue`)·마지막 발송 시각(`lastSendRef`) 보관 (**게임/서버 재시작 필요**, 클라 동작 0) |
| `kubejs/server_scripts/ServerMonitor_Server_v1.js` | HTTP 서버 · 토큰 인증 · 채팅/입퇴장 캡처 · `/status` 스냅샷 · `POST /api/chat` 발송 큐 |
| `config/raks_monitor.json` (서버 폴더 · 저장소에 없음 · 자동 생성) | `enabled` · `port` · `bind` · `token` · `maxChat` |

## 설정 파일 `config/raks_monitor.json`

없으면 첫 로드 때 자동 생성한다 (토큰은 서버에서 `SecureRandom` 24바이트 → hex 48자로만 만들어지고 **Git에 커밋하지 않는다**).

```json
{
  "enabled": true,
  "port": 25580,
  "bind": "0.0.0.0",
  "token": "<48자 hex — 여기 값을 폰 app.py 에 넣는다>",
  "maxChat": 200
}
```

- `enabled: false` → 서버를 띄우지 않는다 (전용 스레드도 안 생김).
- 파일이 있는데 JSON 을 읽지 못하면 **덮어쓰지 않고** 서버를 시작하지 않는다 (콘솔 오류 1줄).
- `token` 이 없거나 16자 미만이면 새로 만들어 파일에 다시 쓴다. `port`·`maxChat` 은 기본값(25580 · 200, 상한 2000)으로 보정한다.
- 콘솔 시작 줄: `[RaksMonitor] HTTP listening on 0.0.0.0:25580 (config: config/raks_monitor.json — token 은 이 파일의 token 값)` — **토큰 값 자체는 로그에 찍지 않는다.**

## 엔드포인트 (전부 토큰 필수 · UTF-8 JSON · `Cache-Control: no-store`)

인증: `?token=<토큰>` 쿼리 **또는** `Authorization: Bearer <토큰>`. 불일치·누락 → `401 {"ok":false,"error":"unauthorized"}`.
`/health` 도 토큰이 필요하다 (토큰 없는 요청에는 아무 정보도 내주지 않는 최소 노출 원칙).

### `GET /health`
```json
{"ok":true}
```

### `GET /status` — 메인 스레드가 약 1초마다(20틱) 만들어 두는 스냅샷
```json
{
  "ok": true,
  "serverTime": 1766728000000,
  "online": 2,
  "maxPlayers": 20,
  "players": [
    { "name": "BroRaks", "uuid": "…", "dim": "kubejs:rrpg", "ping": 12, "joinedAt": 1766727000000 }
  ]
}
```
- `name` = 마인크래프트 아이디 · `dim` = 예 `minecraft:overworld`, `kubejs:rrpg`, `kubejs:rrpg_boss` · `ping` = 못 읽으면 `null` · `joinedAt` = 이번 접속 시각(ms).
- 스냅샷이 아직 없으면(로드 직후·`/reload` 직후 1틱 전) `503 {"ok":false,"error":"starting"}`.

### `GET /chat?since=<id>&limit=<n>`
최근 `maxChat`(기본 200)건 링 버퍼. `id` 는 1부터 1씩 증가하며 `/reload` 뒤에도 이어진다.
```json
{
  "ok": true,
  "serverTime": 1766728000000,
  "lastId": 42,
  "messages": [
    { "id": 40, "ts": 1766727900000, "type": "join",  "player": "BroRaks", "text": "접속했습니다." },
    { "id": 41, "ts": 1766727950000, "type": "chat",  "player": "BroRaks", "text": "안녕!" },
    { "id": 42, "ts": 1766727990000, "type": "leave", "player": "BroRaks", "text": "퇴장했습니다." }
  ]
}
```
- `type` = `chat` | `join` | `leave`. `lastId` 는 필터와 무관하게 항상 최신 id.
- `since` 있으면 `id > since` 만. `limit` 기본 100 · 최대 200(초과하면 200), 0이면 빈 목록. 결과는 오래된 순.
- `since` 없이 `limit` 보다 많으면 **가장 최근 `limit` 건**을 준다 (최초 조회용).
- `since`·`limit` 이 정수가 아니면 `400 {"ok":false,"error":"bad_request","field":"since"}` (또는 `"limit"`).
- 폴링 예: `GET /chat?since=<직전 lastId>&token=…` → 새 메시지만.

### `POST /api/chat` — 모니터에서 게임 안 전체 채팅으로 보내기
본문(JSON · 최대 4096바이트):
```json
{ "message": "안녕하세요!", "sender": "형락" }
```
- `message` 또는 `text` 중 하나(문자열) 필수. `sender` 는 선택(생략 시 `모니터`, 최대 16자).
- 정리 규칙: 앞뒤 공백 제거 · 제어문자/줄바꿈/탭 → 공백 · 연속 공백 1칸 · `§` 색상코드(`§`+문자)제거 · `sender` 의 `[` `]` 제거.
- 길이: 정리 후 **1~200자**.
- 응답 `200`:
```json
{"ok": true, "queued": true, "sender": "형락", "message": "안녕하세요!"}
```
- 실제 방송은 **다음 서버 틱(≤50ms)** 에 메인 스레드가 한다 — HTTP 스레드는 게임 객체를 만지지 않고 `java.util.concurrent.ConcurrentLinkedQueue` 에 `"sender\u0001message"` 문자열만 넣는다.
  - 전체 방송 포맷: `§b[<sender>] §f<message>` (`server.tell(Text.of(...))`)
  - 같은 내용이 채팅 로그 버퍼에도 `{"type":"chat","player":"<sender>","text":"<message>"}` 으로 들어가 앱 화면에 바로 보인다.
- 방어
  - **rate limit**: 0.5초에 1건 (`AtomicLong` CAS). 초과 → `503 {"ok":false,"error":"rate_limited","retryAfterMs":<1~500>}` + `Retry-After: 1`. 검증 실패 요청은 슬롯을 쓰지 않는다.
  - **대기열 상한**: 64건 이상 쌓임 → `503 {"ok":false,"error":"busy"}` + `Retry-After: 1` (틱이 멈춘 경우 방어).
- 오류 응답
  - `400 {"ok":false,"error":"bad_request","field":"body"}` — 본문 없음(Content-Length 없음)·JSON 아님·JSON 객체 아님
  - `400 {"ok":false,"error":"bad_request","field":"message"}` — `message`/`text` 문자열 없음
  - `400 {"ok":false,"error":"empty_message","field":"message"}` — 정리 후 빈 문자열
  - `400 {"ok":false,"error":"too_long","field":"message","max":200}` — 200자 초과
  - `413 {"ok":false,"error":"payload_too_large","max":4096}` — 본문 4096바이트 초과 (읽지 않고 거절)
- `/reload` 뒤에도 `outQueue`(아직 방송하지 않은 대기 메시지)와 `lastSendRef`(rate limit 시각)가 `global.ServerMonitorShared` 로 이어진다.

### 그 밖
- GET 경로(`/health`·`/status`·`/chat`)의 `POST` · `PUT` · `PATCH` · `DELETE` → `405 {"ok":false,"error":"method_not_allowed"}` + `Allow: GET, HEAD`
- `POST` 경로(`/api/chat`)의 `GET` · `PUT` · `PATCH` · `DELETE` → `405 {"ok":false,"error":"method_not_allowed"}` + `Allow: POST`
- 없는 경로 → `404` (내장 라이브러리 기본 응답 `text/plain` "Not Found")
- `HEAD` → 라이브러리가 GET 경로 결과에서 본문만 빼고 응답 · `OPTIONS` → 라이브러리가 204 + `Allow` 자동 응답 · `TRACE`/`CONNECT` → 라이브러리가 연결을 닫음 (curl 같은 일반 클라이언트는 안 씀)

## 구현 메모

- **HTTP 라이브러리**: `com.sun.net.httpserver.HttpServer` 는 KubeJS 클래스 필터(`kubejs.classfilter.txt` 의 `- com.sun` · `- java.net` · `- java.io` · `- java.nio`)에 막혀 `Java.loadClass` 가 실패한다. 그래서 KubeJS(2101.7.2) jar 안에 jarjar 로 동봉된 **tiny-java-server**(`dev.latvian.apps.tinyserver.*` — KubeJS 자체 로컬 웹서버가 쓰는 라이브러리)를 쓴다. 파일 IO 도 같은 이유로 마인크래프트 동봉 commons-io `FileUtils` 를 쓴다 (EconAudit_Server_v1.js 와 같은 방식).
- **CPU 주의**: tiny-java-server 의 accept 루프는 바쁜 대기(spin) 방식이라 전용 스레드 1개가 **CPU 한 코어를 계속** 사용한다 (KubeJS 자체 웹서버와 같은 특성 · 측정 약 99%/1코어). `enabled:false` 로 끌 수 있다.
- **스레드**: HTTP 핸들러는 tinyserver 의 연결별 가상 스레드에서 돈다. 공유 상태는 `AtomicLong`·`AtomicReference`·`Collections.synchronizedList`·`ConcurrentLinkedQueue` 의 Java 객체에만 두고, HTTP 쪽은 미리 만든 JSON 문자열과 그 사본만 읽는다. 게임 객체(`server.players` 등)는 메인 스레드(틱·이벤트)에서만 만진다 → 메인 틱 비차단.
- **채팅 발송(`POST /api/chat`)**: HTTP 스레드는 토큰·본문 검증·정리·rate limit(CAS)만 하고 `outQueue` 에 문자열을 넣는다. `ServerEvents.tick` 의 `tickHandler` 는 **매 틱** `drainOutbox`(최대 20건)로 꺼내 `server.tell(Text.of('§b[<sender>] §f<message>'))` 로 전체 방송하고 `pushMessage('chat', sender, message)` 로 로그 버퍼에 기록한다. 요청 본문은 인증 검사보다 먼저 읽어 두어 401 응답 뒤에도 keep-alive 연결에 본문이 남지 않는다 (4096바이트 초과 본문은 읽지 않고 413).
- **채팅 캡처**: `Profile_Server_v18.js` 의 `PlayerEvents.chat` 이 포맷을 바꾸고 `event.cancel()` 을 부른다. KubeJS 이벤트 버스는 cancel(`EventExit`) 뒤 KubeJS 핸들러를 이어서 부르지 않으므로, KubeJS 보다 먼저 도는 네오포지 `ServerChatEvent` 리스너를 `NativeEvents.onEvent('NORMAL', …)` 로 단다 (KubeJS `chatReceived` 는 LOW). Profile 스크립트는 건드리지 않는다. 입·퇴장은 `PlayerEvents.loggedIn` / `loggedOut`.
- **`/reload` 안전**: 새 로드가 시작될 때 `global.ServerMonitorShared.http` 에 있는 이전 서버를 먼저 `stop()` 하고(닫힘을 기다렸다가) 같은 포트에 다시 바인딩한다(최대 12회 × 60ms 재시도). 채팅 버퍼·`lastId`·`joined`·`outQueue`·`lastSendRef` 도 그릇에 남아 reload 뒤에도 이어진다. `ServerEvents.unloaded`(서버 종료)에서도 `stop()`.
- **Rhino 함정**: KubeJS Rhino(2101.2.7)의 `String.prototype.charCodeAt` 은 숫자 코드가 아니라 글자를 돌려준다 → JSON 이스케이프·토큰 비교는 `charAt`/`String.fromCharCode` 비교로만 한다. 문자열은 전부 배열 `join` 으로 만든다. 메시지 정리는 정규식(`/[\u0000-\u001f\u007f]/g` · `/§.?/g` 등)으로 한다.

## 형락님이 서버 PC에서 할 일

1. 팩 반영 뒤 **서버(게임)를 한 번 재시작** — `ServerMonitor_Shared_v1.js` 는 startup 파일이라 재시작이 필요하다.
2. 서버 폴더 `config/raks_monitor.json` 이 자동 생성되는지 확인하고, 그 안의 `token` 을 폰 `app.py` 에 넣는다.
3. 외부(폰)에서 접속하려면 공유기 **포트포워딩 TCP 25580 → 서버 PC 25580** 과 윈도우 방화벽 인바운드 허용을 연다. 폰이 같은 와이파이면 `http://<서버PC 내부IP>:25580` 로 바로 된다.
4. 확인: `GET http://raks.kro.kr:25580/health?token=<토큰>` → `{"ok":true}` / `/status` · `/chat`. 채팅 발송은 `POST /api/chat` (`Authorization: Bearer <토큰>`, 본문 `{"message":"안녕"}`).
5. 서버 콘솔에서 `[RaksMonitor] HTTP listening on 0.0.0.0:25580 (config: config/raks_monitor.json — token 은 이 파일의 token 값)` 1줄 확인.
