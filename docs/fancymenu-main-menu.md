# Raks Create 메인 화면 (FancyMenu 3.11.2)

타이틀 화면을 스팀펑크 열차마을 배경 + 좌측 다크 브론즈 사이드바로 바꾸는 설정입니다.
`pack/config/` 는 `pack-builder` 가 `pack.zip` 에 그대로 넣습니다.

## 파일

| 경로 | 설명 |
| --- | --- |
| `pack/config/fancymenu/customization/raks_create_main_menu.txt` | 타이틀 화면 레이아웃 (`identifier = title_screen`) |
| `pack/config/fancymenu/assets/raks/bg_train_village.png` | 배경 1920×1080 (화면에 꽉 차게 늘어남) |
| `pack/config/fancymenu/assets/raks/sidebar_bronze.png` | 사이드바 948×2160 (반투명 다크 브론즈 유리 패널 + 금박 세리프 타이틀 헤더·MENU·구분선·푸터) |
| `pack/config/fancymenu/assets/raks/btn_start_{normal,hover}.png` | `게임 시작` 금장 버튼 |
| `pack/config/fancymenu/assets/raks/btn_settings_{normal,hover}.png` | `설정` |
| `pack/config/fancymenu/assets/raks/btn_quit_{normal,hover}.png` | `게임 종료` |
| `pack/config/fancymenu/assets/raks/badge_server.png` | 우측 상단 서버 주소 배지 (`raks.kro.kr`) — 주소 글자가 그림에 구워져 있어 주소를 바꾸면 PNG 를 다시 만들어야 함 |
| `pack/config/fancymenu/options.txt` | 전역 설정 (`##[customization]` 의 `show_customization_overlay = 'false'` 로 상단 메뉴바 숨김, `##[tutorial]` 의 `show_welcome_screen = 'false'` 로 첫 실행 환영 화면 끔) |

## 상단 메뉴바 숨김

FancyMenu 3.11.2 는 `config/fancymenu/options.txt` 의 `show_customization_overlay` 기본값이 `true` 라서,
처음 켜면 타이틀 화면 위에 커스터마이징 메뉴바가 뜹니다. 이 값을 `false` 로 두면 메뉴바가 나오지 않습니다.

- 키 이름·기본값은 `fancymenu_neoforge_3.11.2_MC_1.21.1.jar` 의 `de.keksuccino.fancymenu.Options` 에서 확인했습니다
  (`show_customization_overlay`, Boolean, 기본 `true`, 카테고리 `customization`).
- 메뉴바의 `Hide` 항목(`hide_menu_bar`)도 같은 값을 `false` 로 바꾸는 동작입니다 (`CustomizationOverlayUI`).
- `CustomizationOverlay.isOverlayVisible()` 은 `modpack_mode` 가 `true` 이거나 `show_customization_overlay` 가 `false` 이면 메뉴바를 그리지 않습니다.
  `modpack_mode` 는 메뉴바 단축키까지 막히므로, 편집이 필요할 때 다시 켤 수 있는 `show_customization_overlay` 만 내렸습니다.
- 파일 형식은 Konkrete `Config` 형식입니다: `##[카테고리]` 아래 `B:키 = '값';`.
- 이 파일은 `launcher` 의 `preserve` 목록에 없어서 패치 때마다 다시 깔리고, 그때마다 메뉴바는 숨김 상태로 돌아갑니다.

## 첫 실행 환영 화면("Welcome to FancyMenu!") 끄기

FancyMenu 3.11.2 는 첫 타이틀 화면에서 문서 안내 창(환영 화면)을 한 번 띄웁니다.
`config/fancymenu/options.txt` 의 `show_welcome_screen` 을 `false` 로 두면 뜨지 않습니다.

- 키 이름·기본값은 `fancymenu_neoforge_3.11.2_MC_1.21.1.jar` 의 `de.keksuccino.fancymenu.Options` 생성자 바이트코드에서 확인했습니다
  (`show_welcome_screen`, Boolean, 기본 `true`, 카테고리 `tutorial`, 파일은 `config/fancymenu/options.txt`).
- 표시 조건은 `MixinMinecraft.before_setScreen_FancyMenu` 에 있습니다: `show_welcome_screen` 이 `true` 이고
  `modpack_mode` 가 `false` 이며 화면이 `TitleScreen` 일 때만 창을 엽니다(열기 직전에 값을 `false` 로 저장).
  우리 팩은 `modpack_mode = 'false'` 라서 조건이 성립하므로, 이 키를 직접 내려야 창이 뜨지 않습니다.
- 이 파일은 패치 때마다 통째로 다시 깔리므로, 이 줄이 없으면 친구들 PC에서 패치 후 환영 화면이 다시 뜹니다.

## 버튼과 동작

| 버튼 | FancyMenu 액션 | 값 |
| --- | --- | --- |
| 게임 시작 | `joinserver` | `raks.kro.kr` |
| 설정 | `opengui` | `options_screen` |
| 게임 종료 | `quitgame` | (없음) |

버튼 글자는 텍스처에 그려져 있고, 레이아웃의 `label` 은 비어 있습니다.
글자를 바꾸려면 버튼 PNG 를 다시 만들어야 합니다.

## 좌표 규칙

1920×1080 디자인 좌표를 기준으로, 모든 위치·크기를 `guiheight` 비율의
`calc` 플레이스홀더로 적었습니다. 그래서 해상도나 GUI 배율이 달라도
사이드바·버튼·배지의 비율이 그대로 유지됩니다.

### ⚠ calc 안의 중첩 플레이스홀더는 이스케이프하지 말 것

FancyMenu 는 `advanced_posx` 같은 값을 `PlaceholderValueParser` 로 **이스케이프 없이 그대로**
읽고, `PlaceholderScanner` 는 `{"placeholder":` 라는 글자열을 찾습니다. 그래서 파일에 적힌
값은 실제 모드가 저장하는 아래 형태여야 합니다.

```
advanced_width = {"placeholder":"calc","values":{"expression":"{"placeholder":"guiheight"}/1080*474","decimal":"false"}}
```

`\"placeholder\"` 처럼 한 번 더 JSON 이스케이프하면 안쪽 `guiheight` 를 인식하지 못해
calc 가 실패하고, 그 속성은 기본값(`Integer.MIN_VALUE`)으로 남아 요소가 화면 밖으로 밀립니다.
**증상: 배경과 바닐라 버튼 숨김만 적용되고 사이드바·배지·커스텀 버튼이 하나도 안 보임.**

레이아웃을 다시 만들 때는 아래 도구를 씁니다 (`tools/fancymenu/`).

| 도구 | 하는 일 |
| --- | --- |
| `gen_layout.py` | `pack/config/fancymenu/customization/raks_create_main_menu.txt` 생성 |
| `fm_sim.py` | FancyMenu 3.11.2 파서·플레이스홀더 규칙 재현 — 요소 좌표가 `-2147483648` 인지 확인 |
| `check_layout.py` | 자산·버튼 액션·숨김 위젯·해상도별 배치 자체 점검 (`모든 검사 통과` 나와야 함) |
| `make_sidebar_v3.py` | `sidebar_bronze.png` 재생성 — 지금 쓰는 헤더 (Cinzel Decorative · Cinzel, OFL) |
| `make_sidebar.py` | 예전 v2 헤더 (기어 엠블럼) — 기록용 |
| `preview_final.py` | 실제 레이아웃 파일과 텍스처로 미리보기 렌더 |

```
python3 tools/fancymenu/gen_layout.py
python3 tools/fancymenu/check_layout.py
python3 tools/fancymenu/preview_final.py
```

- 사이드바: 폭 `guiheight/1080*474`(패널 430 + 오른쪽 그림자), 높이는 `%guiheight%` (화면 전체)
- 버튼: `x = guiheight/1080*34`, `폭 = guiheight/1080*362`, `높이 = guiheight/1080*72`
  - y = `384`, `478`, `572` (디자인 좌표, 22px 간격)
- 배지: `x = guiwidth - guiheight/1080*468`, `y = guiheight/1080*52`

## 숨긴 바닐라 요소

싱글플레이·멀티플레이·설정·게임 종료·모드(NeoForge) 버튼, 언어·접근성·Realms 버튼,
Minecraft 로고·스플래시·브랜딩·Realms 알림 아이콘을 `is_hidden = true` 로 숨깁니다.
저작권 표기는 그대로 둡니다.

Create 모드의 고글(설정) 버튼은 FancyMenu 위젯 식별자가 없어 레이아웃으로는 숨길 수 없습니다.
그래서 런처가 게임을 실행하기 직전에 Create 클라이언트 설정의 키 하나만 0 으로 맞춥니다
(`launcher/CreateClientConfig.cs` → `config/create-client.toml` 의 `[client] mainMenuConfigButtonRow`).
Create 6.x 기본값은 2 이고, 0 이면 타이틀 화면에 버튼을 아예 만들지 않습니다.
다른 Create 설정(툴팁·오버레이 색·소리 등)과 주석은 건드리지 않습니다.

## 필요한 모드

이 설정은 **FancyMenu 3.11.2 (NeoForge 1.21.1) + Konkrete** 가 설치되어 있어야 동작합니다.
모드가 없으면 마인크래프트 기본 타이틀 화면이 그대로 나옵니다.
