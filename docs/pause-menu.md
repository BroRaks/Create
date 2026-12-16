# ⏸ ESC 메뉴 — 에메랄드 모던 글래스 (Pause v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. ESC 를 누르면 바닐라 일시정지 화면 대신
**유리 카드 3장 + 2×3 타일**의 커스텀 창이 뜹니다.
시안 `esc_시안_5_모던글래스` 를 그대로 옮겼습니다 (2026-12-17 형락님 선택).

## 파일 세트 (v1)

| 파일 | 역할 |
|---|---|
| `kubejs/client_scripts/Pause_Client_v1.js` | 화면 그리기 · 클릭 · 키 · PauseScreen 가로채기 |
| `kubejs/assets/kubejs/textures/gui/pause_glass/card_on.png` · `card_on_hover.png` | 계속하기 카드 (민트 발광) |
| `…/card_off.png` · `card_off_hover.png` | 설정 · 나가기 카드 (실버 헤어라인) |
| `…/tile.png` · `tile_hover.png` | 우측 타일 (98×71 = 90×63 + 글로우 여백 4) |
| `…/ic_profile` `ic_shop` `ic_attend` `ic_mail` `ic_rank` `ic_exchange` `.png` | 타일 아이콘 22×22 |
| `…/ic_play` `ic_gear` `ic_power` `.png` | 카드 아이콘 20×20 |
| `…/ic_wifi.png` | 상단 핑 표시 13×13 |
| `…/chip.png` `keycap.png` `dot.png` | 핑 뱃지 · 키캡 · 민트 점 |
| `…/pill.png` `pill_hover.png` `pill_on.png` `pill_on_hover.png` | 확인 창 단추 |
| `…/confirm.png` | 나가기 확인 창 바탕 |

텍스처는 모두 디자인 캔버스 **640×360 기준 1:1 픽셀**로 만든 것이라, 게임에서는 늘리지 않고
그 크기 그대로 `blit` 합니다 (11인자 blit · `TEX_SIZE` 와 PNG 해상도 일치).

## 화면

* 디자인 캔버스 640×360. 실제 창에서는 `k = min((w-8)/640, (h-8)/360)` (최대 2배)로 통째로
  확대/축소하고 가운데 정렬합니다 — GUI 배율·해상도가 달라도 겹치거나 잘리지 않습니다.
* **상단** — `PAUSE` · `일시 정지` · 민트 밑줄. 우측에는 지금 접속한 서버 이름 · 핑(ms) · 시계.
  서버 이름은 `mc.getCurrentServer().name`, 핑은 `PlayerInfo.getLatency()`, 시계는 실제 시각입니다.
* **좌측 카드 3장** — 같은 크기(196×63). `계속하기` 만 민트 테두리 + 발광 + 점(천천히 커졌다 작아짐),
  `설정` · `나가기` 는 실버 헤어라인. 마우스를 올리면 hover 텍스처로 바뀝니다.
* **우측 타일 2×3** — 프로필 · 상점 / 출석 · 우편함 / 랭킹 · 거래소. 아이콘 + 한글 라벨, 호버 시 민트 테두리.
* **하단** — `[ESC] 게임으로 돌아가기` · `[TAB] UI 숨기기`.

## 동작

| 누르는 것 | 하는 일 |
|---|---|
| `계속하기` 또는 **ESC** | 창을 닫고 게임으로 (`mc.setScreen(null)`) |
| `설정` | 바닐라 설정 화면 (`OptionsScreen(lastScreen, options)`) — 닫으면 이 메뉴로 돌아옵니다 |
| `나가기` | 확인 창 → `나가기` 면 `mc.disconnect(new TitleScreen())`. 싱글 플레이면 '월드를 저장하고…' 로 문구가 바뀝니다 |
| `프로필` | 창을 닫고 `/프로필` |
| `상점` | 창을 닫고 `/상점` |
| `출석` | 창을 닫고 `/출석` |
| `우편함` | 창을 닫고 `/우편함` |
| `랭킹` | 창을 닫고 `/랭킹` |
| `거래소` | 창을 닫고 `/경매` |
| **TAB** 또는 **F1** | HUD 숨기기 켜고 끄기 (`mc.options.hideGui`) |

명령은 `ClientPacketListener.sendCommand(String)` 로 보냅니다 (생활 수첩 탭과 같은 경로).
바닐라의 피드백 보내기 · 버그 신고 · LAN 에 열기 · 발전 과제 · 통계 단추는 화면 자체를
갈아 끼우므로 남지 않습니다.

## 왜 FancyMenu 가 아니라 KubeJS 인가

FancyMenu 3.11.2 는 `pause_screen` 레이아웃과 바닐라 단추 숨김(`VanillaWidgetElement.vanillaButtonHidden`)을
지원합니다. 하지만 **명령 실행 액션은 `ExecuteCommandAsIntegratedServerAction` 하나뿐**이고,
그 바이트코드는 `Minecraft.getSingleplayerServer()` 로 통합 서버를 잡은 뒤에만
`Commands.performPrefixedCommand` 를 돌립니다. 랙스 크리에이트는 전용 서버라
`getSingleplayerServer()` 가 null → 타일 6개가 아무 일도 하지 않습니다. 그래서 KubeJS 로 만들었습니다.

KubeJS 쪽 근거는 실제 1.21.1 클래스에서 확인했습니다
(`ClientPacketListener.sendCommand` · `Minecraft.disconnect(Screen)` · `OptionsScreen(Screen, Options)` ·
`Screen.renderBackground/keyPressed/isPauseScreen` · `ScreenEvent$Opening`).

## 구현 메모 (다음에 고칠 때)

* `ScreenEvent$Opening` 에서 `PauseScreen` 만 골라 취소하고, 다음 틱에 이 창을 엽니다.
  플레이어가 없을 때(타이틀 화면)는 가로채지 않습니다.
* `Screen` 에는 자체 `mouseClicked` 가 없고 `ContainerEventHandler` 기본 구현을 씁니다.
  그래서 클릭을 **두 길**로 받습니다 — ① JavaAdapter `mouseClicked`, ② `ScreenEvent$MouseButtonPressed$Pre`
  (제목이 `일시 정지` 인 창일 때만). 같은 좌표·같은 항목의 클릭은 120ms 안에 두 번 처리하지 않습니다.
* 텍스처가 없거나 `blit` 이 실패하면 그 조각만 `fill` 로 폴백합니다 (게임이 죽지 않습니다).
* 좌표는 `work/esc/spec.py`(설계) → `work/esc/build_tex.py`(텍스처) → `work/esc/render.py`(미리보기)
  → 이 스크립트 순서로 같은 값을 씁니다. 좌표를 고칠 때 네 곳을 같이 봐야 합니다.
* 검사: `python3 esc_qa/run_qa.py` (구문·Rhino 재선언·블록 스코프·텍스처 해상도·동작 820 assert),
  `python3 esc_qa/draw_trace.py 1280 720 out.png` (스크립트가 실제로 그린 draw op 재합성).
