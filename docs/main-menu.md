# Raks Create 메인 화면 (KubeJS 클라이언트)

2026-12-23: FancyMenu 3.11.2 · Konkrete · Melody(약 38.5MB)를 빼고, 그 모드가 그려 주던
타이틀 화면을 KubeJS 클라이언트 스크립트 하나로 그대로(1:1) 대신 그립니다.
화면 구성·좌표·텍스처·버튼 동작은 예전 FancyMenu 레이아웃(`raks_create_main_menu.txt`, `1.5.39` 까지 사용)과 같습니다.

## 파일

| 경로 | 설명 |
| --- | --- |
| `pack/kubejs/client_scripts/MainMenu_Client_v1.js` | 타이틀 화면 대체 스크립트 (`ScreenEvent$Opening` → 커스텀 Screen) |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/bg_train_village.png` | 배경 1920×1080 (화면에 꽉 차게 늘어남) |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/sidebar_bronze.png` | 사이드바 948×2160 (반투명 다크 브론즈 유리 패널 + 금박 세리프 타이틀 헤더·MENU·구분선·푸터) |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/btn_start_{normal,hover}.png` | `게임 시작` 금장 버튼 |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/btn_settings_{normal,hover}.png` | `설정` |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/btn_quit_{normal,hover}.png` | `게임 종료` |
| `pack/kubejs/assets/kubejs/textures/gui/main_menu/badge_server.png` | 우측 상단 서버 주소 배지 (`raks.kro.kr`) — 주소 글자가 그림에 구워져 있어 주소를 바꾸면 PNG 를 다시 만들어야 함 |

텍스처는 예전 `pack/config/fancymenu/assets/raks/` 에 있던 같은 파일을 경로만 옮긴 것입니다(바이트 동일).
`pack/config/fancymenu/` 폴더와 FancyMenu·Konkrete·Melody jar 는 저장소에서 삭제했고,
런처 매니페스트의 삭제 규칙(`config`·`mods` 삭제 루트)이 기존 설치의 잔여 파일도 지웁니다.

## 동작 (예전 FancyMenu 액션 그대로)

| 버튼 | 하는 일 | 비고 |
| --- | --- | --- |
| 게임 시작 | `raks.kro.kr` 로 접속 (`ConnectScreen.startConnecting`) | 예전 `joinserver` 와 같게, 서버 목록에 같은 주소가 없으면 추가·저장 후 연결 |
| 설정 | `new OptionsScreen(지금 화면, mc.options)` 를 연다 | `opengui = options_screen` 과 같음. 닫으면(Done) 이 메인 화면으로 돌아옴 |
| 게임 종료 | `Minecraft.stop()` | `quitgame` 과 같음 |
| 저작권 문구 (오른쪽 아래) | `new CreditsAndAttributionScreen(지금 화면)` | 바닐라 TitleScreen 의 그 버튼과 같음 |

- 버튼 글자는 텍스처에 그려져 있고 코드에는 글자가 없습니다.
- 마우스가 버튼 위에 있거나 키보드 포커스(Tab/Shift+Tab)면 hover 텍스처, 아니면 normal 텍스처.
- 왼쪽 클릭으로 누른 자리에서 떼면 동작하고, 클릭 소리는 바닐라와 같은 `UI_BUTTON_CLICK`(피치 1.0).
- Enter · Numpad Enter · Space 로 포커스된 버튼을 누르고, ESC 로는 닫히지 않습니다(바닐라 TitleScreen 과 같음).
- 화면은 `ScreenEvent$Opening` 에서 바닐라 `TitleScreen` 이 열리려 할 때 이 Screen 으로 바꿔 끼웁니다
  (`event.setNewScreen(...)` — NeoForge 1.21.1 의 `Minecraft.setScreen` 이 그대로 엽니다).
  다른 모드의 타이틀 화면 부가 버튼(Create 고글 버튼 등)은 TitleScreen 이 만들어지지 않으므로 뜨지 않습니다.
  (런처의 `create-client.toml` `mainMenuConfigButtonRow = 0` 처리도 그대로 둡니다 — 해가 없습니다.)
- **안전망(틱)**: `ClientTickEvent$Pre` 에서 `mc.screen` 이 바닐라 `TitleScreen` 이면 곧바로 이 화면으로 바꿉니다.
  `Opening` 을 놓쳤거나(다른 모드가 먼저 가로챈 경우·스크립트 로드 타이밍), ESC→타이틀로 나가기·재접속·설정 화면 복귀
  등으로 바닐라 `TitleScreen` 이 남더라도 다음 틱(렌더 전)에 교체됩니다.
  (KubeJS 의 `ClientEvents.tick` 은 `mc.level`·`mc.player` 가 있을 때만 불려 타이틀 화면에서는 한 번도 오지 않습니다 —
  `MinecraftClientMixin.kjs$postTickClient` 바이트코드 확인. 그래서 NeoForge `ClientTickEvent$Pre` 를 씁니다.)

## 2026-12-24 수정 — 1.5.41 에서 바닐라 타이틀 화면이 그대로 뜨던 원인

- 원인: v1 의 `isVanillaTitleScreen(s)` 가 `s.getClass().getName()` 으로 화면 클래스를 읽었는데,
  KubeJS 가 쓰는 Rhino(`dev.latvian.mods.rhino 2101.2.7`)의 Java 객체에는 **`getClass()` 가 없습니다**
  (`TypeError: Cannot find function getClass in object <class>@<hash>`, 실제 Rhino 로 재현·2026-12-10 실기 로그에도
  `scr.getClass().getName()` 이 빈 문자열로 찍힘). `try/catch` 가 이 예외를 삼켜 매번 `false` 가 됐고,
  `ScreenEvent$Opening` 핸들러가 `event.setNewScreen(...)` 을 한 번도 호출하지 못해 바닐라 화면이 그대로 떴습니다.
- 수정: `Java.loadClass('net.minecraft.client.gui.screens.TitleScreen')` 클래스와 `instanceof` 로 판정하고
  (`TitleScreen` 하위 클래스 포함), 클래스 판정이 안 될 때만 `String(s)`(`"net.minecraft.client.gui.screens.TitleScreen@<hash>"`)
  로 폴백합니다. `getClass()` 는 코드에서 완전히 제거했습니다.
- 로딩 타이밍은 원인이 아니었습니다: 실기 `latest.log` 에서 KubeJS Client 스크립트 로드(리소스 리로드 완료·TitleScreen init 보다 앞섬)와
  `Minecraft.getInstance()` 준비가 모두 TitleScreen 이 열리기 전에 끝납니다. 다만 인스턴스를 놓쳤을 때를 대비해 화면이 열릴 때·틱마다 다시 잡습니다.
- 실제 API 대조(2026-12-24): Minecraft 1.21.1 공식 mappings · NeoForge 21.1.268 jar(`ScreenEvent$Opening.getNewScreen()/setNewScreen(Screen)`,
  `ClientTickEvent$Pre`) · KubeJS 2101.7.2-build.381 바이트코드(`NativeEventWrapper.onEvent`, `MinecraftClientMixin`) 기준으로
  `mainmenu_qa/api_signatures.json` 에 정리했고 `mainmenu_qa/run_qa.py` 가 실제 Rhino 실행(`RhinoMenuCheck`)까지 검사합니다.

## 좌표 규칙

1920×1080 디자인 좌표를 기준으로, 모든 위치·크기를 `guiheight`(화면 높이, GUI 좌표) 비율로 계산합니다.
`H = Screen.height`, `W = Screen.width`, `k = H / 1080`, 반올림은 `R(v) = floor(v + 0.5)`(FancyMenu `calc(decimal=false)` 의 `Math.round`).

- 사이드바: `x = 0`, `y = 0`, `w = R(k*474)` (패널 430 + 오른쪽 그림자), `h = H` (화면 전체)
- 버튼: `x = R(k*34)`, 폭 `w = R(k*362)`, 높이 `h = R(k*72)`, `y = R(k*384)`·`R(k*478)`·`R(k*572)` (22px 간격)
- 배지: `x = R(W - k*468)`, `y = R(k*52)`, `w = R(k*372)`, `h = R(k*56)`
- 저작권 문구(바닐라): `x = W - 글자폭 - 2`, `y = H - 10` (클릭 영역 `w = 글자폭`, `h = 10`)
- 버전 문구(바닐라): `x = 2`, `y = H - 10` — `"Minecraft <버전>"` + 모드 환경이면 `I18n("menu.modded")` → ` (Modded)`

해상도나 GUI 배율(2/3/4)이 달라도 비율이 그대로 유지됩니다.

## 그리기 방식

- 배경·버튼: 바닐라 `GuiGraphics.blit` 로 텍스처 전체(uv 0..1)를 목표 사각형에 늘려 그립니다 — FancyMenu 도 같은 blit 이었습니다.
- 사이드바·배지: FancyMenu 는 부드러운 이미지 셰이더로 줄여 그렸으므로, 여기서는 이 두 텍스처만
  `AbstractTexture.setFilter(true, false)`(선형 필터)를 켜 같은 '부드러운 축소'를 냅니다.
- 그리는 순서(예전 레이아웃 순서와 같음): 배경 → 사이드바 → 게임 시작 → 설정 → 게임 종료 → 배지 → 저작권 문구 → 버전 문구.
- 바닐라 TitleScreen 이 그리던 로고·스플래시·모드/언어/접근성 버튼·NeoForge 브랜딩·파노라마는 그리지 않습니다
  (예전 FancyMenu 레이아웃도 이것들을 모두 숨기고 있었습니다).
- Iris 가 설치되어 있으면 화면 `init()` 에서 `Iris.onLoadingComplete()` 를 한 번 불러 줍니다 — 예전에는 바닐라
  TitleScreen 이 실제로 열리면서 Iris 가 셰이더 파이프라인을 미리 준비했는데(MixinTitleScreen), 이제 TitleScreen 을
  만들지 않으므로 그 준비만 그대로 이어 줍니다. Iris 가 없으면 조용히 넘어갑니다.

## 필요한 것

- `kubejs-neoforge-2101.7.2` (NeoForge 1.21.1). 별도 모드는 필요 없습니다.
- 클라이언트 스크립트이므로 수정 후에는 게임을 재시작하거나 `/reload` 로 리소스를 다시 읽으면 됩니다(스크립트 변경은 재시작 권장).
