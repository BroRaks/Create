# Raks Create 메인 화면 (FancyMenu 3.11.2)

타이틀 화면을 스팀펑크 열차마을 배경 + 좌측 다크 브론즈 사이드바로 바꾸는 설정입니다.
`pack/config/` 는 `pack-builder` 가 `pack.zip` 에 그대로 넣습니다.

## 파일

| 경로 | 설명 |
| --- | --- |
| `pack/config/fancymenu/customization/raks_create_main_menu.txt` | 타이틀 화면 레이아웃 (`identifier = title_screen`) |
| `pack/config/fancymenu/assets/raks/bg_train_village.png` | 배경 1920×1080 (화면에 꽉 차게 늘어남) |
| `pack/config/fancymenu/assets/raks/sidebar_bronze.png` | 사이드바 948×2160 (로고·MENU·구분선·푸터가 함께 들어 있음) |
| `pack/config/fancymenu/assets/raks/btn_start_{normal,hover}.png` | `게임 시작` 금장 버튼 |
| `pack/config/fancymenu/assets/raks/btn_settings_{normal,hover}.png` | `설정` |
| `pack/config/fancymenu/assets/raks/btn_quit_{normal,hover}.png` | `게임 종료` |
| `pack/config/fancymenu/assets/raks/badge_server.png` | 우측 상단 서버 주소 배지 |

## 버튼과 동작

| 버튼 | FancyMenu 액션 | 값 |
| --- | --- | --- |
| 게임 시작 | `joinserver` | `182.211.20.81:25565` |
| 설정 | `opengui` | `options_screen` |
| 게임 종료 | `quitgame` | (없음) |

버튼 글자는 텍스처에 그려져 있고, 레이아웃의 `label` 은 비어 있습니다.
글자를 바꾸려면 버튼 PNG 를 다시 만들어야 합니다.

## 좌표 규칙

1920×1080 디자인 좌표를 기준으로, 모든 위치·크기를 `guiheight` 비율의
`calc` 플레이스홀더로 적었습니다. 그래서 해상도나 GUI 배율이 달라도
사이드바·버튼·배지의 비율이 그대로 유지됩니다.

- 사이드바: 폭 `guiheight/1080*454`, 높이는 `%guiheight%` (화면 전체)
- 버튼: `x = guiheight/1080*34`, `폭 = guiheight/1080*362`, `높이 = guiheight/1080*72`
  - y = `384`, `478`, `572` (디자인 좌표, 22px 간격)
- 배지: `x = guiwidth - guiheight/1080*468`, `y = guiheight/1080*52`

## 숨긴 바닐라 요소

싱글플레이·멀티플레이·설정·게임 종료·모드(NeoForge) 버튼, 언어·접근성·Realms 버튼,
Minecraft 로고·스플래시·브랜딩·Realms 알림 아이콘을 `is_hidden = true` 로 숨깁니다.
저작권 표기는 그대로 둡니다.

## 필요한 모드

이 설정은 **FancyMenu 3.11.2 (NeoForge 1.21.1) + Konkrete** 가 설치되어 있어야 동작합니다.
모드가 없으면 마인크래프트 기본 타이틀 화면이 그대로 나옵니다.
