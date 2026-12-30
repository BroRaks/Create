# ⏸ ESC 메뉴 — ESC-A 「모노 다크 글래스 런처」 (Pause v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. ESC 를 누르면 바닐라 일시정지 화면 대신
**풀스크린 다크 글래스 런처**가 뜹니다 (게임 화면은 뒤에 비친다).
2026-12-30 형락님이 확정한 시안 **ESC-A · 모노 다크 글래스 런처**를 1:1 로 옮겼습니다.

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/client_scripts/Pause_Client_v1.js` | 화면 그리기 · 클릭 · 드래그 · 키 · PauseScreen 가로채기 · 설정 저장 |
| `kubejs/assets/kubejs/textures/gui/pause_launcher/*.png` | 73장 — Phosphor 아이콘 39장(`ic_*.png`, 192×192 순백) + 유리판·버튼 34장 (모두 8-bit RGBA · straight alpha) |
| `…/pause_launcher/CREDITS.txt` | Phosphor Icons (MIT) 고지 + 사용 SVG 목록 |
| 발생기(저장소 밖) | `esc_a_apply_work/gen/gen_textures.py` · `esc_a_qa/run_qa.py` · `esc_a_qa/preview.py` |

아이콘은 [Phosphor Icons](https://github.com/phosphor-icons/core) `fill` SVG(currentColor→흰색)를
`resvg` 로 192×192 PNG 로 래스터화한 것입니다. 코드로 도형을 그리지 않습니다.
유리판 텍스처는 모두 논리 1600×900 좌표 기준 크기의 2배 픽셀(슈퍼샘플 4× → LANCZOS)입니다.
글자는 이미지에 굽지 않고 게임 글꼴(maplestory.ttf)로 그립니다.

## 화면

* **논리 좌표 1600×900** (시안 목업과 같은 좌표). `k = min(sw/1600, sh/900)` 로 통째로 확대/축소하고 가운데 정렬 —
  GUI 배율·해상도가 달라도 겹치거나 잘리지 않습니다. 1920×1080 · GUI 배율 3 이면 GUI 640×360 → `k=0.4`.
* **좌상단** — `RAKS CREATE · 핑(ms)` 칩 (핑은 `PlayerInfo.getLatency()`, 모르면 `-- ms`).
* **우상단** — **검색(돋보기)** · **`아이콘 크게` 토글**(5열 ↔ 4열 · 12개/페이지) · **X(닫기)**.
* **중앙** — 5열×4행 순백 플랫 아이콘 20종. 호버 시 반투명 화이트 유리 라운드 타일.
* **하단 좌측** — `[ESC] 게임으로 돌아가기 · 길게 눌러 순서 편집 · 우측 상단 검색`
* **하단 우측** — 원형 퀵 7개: **계속하기 · 설정 · 사운드 · HUD 편집 · 우편함 · 채팅 · 나가기**(확인 모달).
  호버 시 툴팁. 읽지 않은 우편이 있으면 우편함에 빨간 점. (`사운드` → `docs/audio-mixer.md` 사운드 믹서)

### 메뉴 20종

| # | 라벨 | 동작 | 비고 |
|---|---|---|---|
| 1 | 프로필 | `/프로필` | 기본 핀 고정 |
| 2 | 상점 | `/상점` | |
| 3 | 출석 | `/출석` | 오늘 받을 수 있을 때만 빨간 배지 `1` |
| 4 | 우편함 | `/우편함` | 읽지 않은 우편 수 배지 |
| 5 | 랭킹 | `/랭킹` | |
| 6 | 거래소 | `/거래소` | |
| 7 | 파티 | `/파티` | |
| 8 | 지도 | `global.RRPGWorld.cli.open()` → 실패 시 `/대륙지도` | |
| 9 | 영토 보호 | `/청크` | |
| 10 | 생활 | `/생활` | |
| 11 | 능력치 | `global.MenuCore.cli.openTab('stats')` | |
| 12 | 스킬 | `global.MenuCore.cli.openTab('skill')` | |
| 13 | 도감 | `global.MenuCore.cli.openTab('codex')` | |
| 14 | 물고기도감 | `/물고기도감` | |
| 15 | 낚시 상점 | `/낚시상점` | |
| 16 | 물고기 판매 | `global.FishingCore.cli.openSell()` | 판매 화면. `/물고기판매`(손에 든 것 즉시 판매)가 아님 |
| 17 | 그룹 보이스 | `global.VoiceGroupShared.cli.requestOpen()` → 실패 시 `/그룹` | |
| 18 | 이름변경 | `/이름변경` | |
| 19 | 메뉴 | `/메뉴` | |
| 20 | 서버 안내 | `global.MenuCore.cli.doCard('rules')` → 실패 시 `/메뉴` | |

OP 전용 명령(`/강화` · `/감정` · `/각인` · `/RRPG보스` 등)과 새 명령어는 넣지 않았습니다.
명령은 `ClientPacketListener.sendCommand(String)` 로 보냅니다. 훅이 없거나 실패하면 `fallback` 명령,
그것도 없으면 화면이 열리지 않고 안내 문구(토스트)만 띄웁니다.

### 배지 — 가짜 숫자 없음

* **출석 `1`**: `global.Attendance.cli.state()` 가 있고 `todayClaimable && !claimedToday && date == 오늘(KST)` 일 때만.
  지난 날짜의 상태나 이미 받은 상태면 표시하지 않습니다.
* **우편 배지 / 빨간 점**: `global.Mail.cli.state()` 의 `unread > 0` 일 때만. 상태가 없으면 표시하지 않습니다.

### 편의 기능 3종

1. **검색 필터** — 돋보기 클릭 **또는 바로 타이핑** → 검색창이 열리고 한글/영문 라벨·키워드로 즉시 필터합니다.
   결과가 5개 이하면 시안처럼 큰 아이콘 한 줄, 6개 이상이면 5열 압축 그리드. 결과를 클릭하면 바로 열립니다.
   `X` 버튼/백스페이스로 지우고, 빈 값이면 전체 메뉴로 복귀, `ESC` 로 검색을 닫습니다. (EditBox 는 화면에 그리지 않고
   입력만 받아 커스텀 스타일로 그립니다 — Codex_Client_v1.js 와 같은 방식)
2. **`아이콘 크게`** — 5열 기본 ↔ 4열 대형(92px 아이콘 · 12개/페이지) + 좌우 화살표 · 페이지 점.
   설정은 즉시 저장됩니다.
3. **순서 편집** — 타일 **길게 누르기(0.35초)** 또는 편집 중 드래그.
   * 상단 편집 바: `순서 편집` · `초기화` · `완료` · `자동 저장` 칩
   * 타일을 끌어 순서 재배치, 놓을 자리는 점선 + `여기로 이동` 안내
   * 왼쪽 위 **핀 아이콘**으로 상단 고정 / 해제 (고정 구역으로 끌어다 놓아도 고정)
   * `초기화` = 순서·핀만 기본값으로 (`아이콘 크게`·검색은 건드리지 않음)
   * 변경(드래그·핀·초기화·아이콘 크게)은 **즉시 저장** — `완료`/`ESC` 는 편집 모드만 닫습니다.

## 저장 — `esc_menu_prefs.json`

```json
{
  "version": 1,
  "iconSize": "normal",
  "order": ["profile", "shop", "attend", "mail", "rank", "exchange", "party", "map", "chunk", "life",
            "stats", "skill", "codex", "fishcodex", "fishshop", "fishsell", "voice", "rename", "menu", "rules"],
  "pinned": ["profile"],
  "updatedAt": 1798580000000
}
```

* 본 저장: **게임 폴더 루트 `esc_menu_prefs.json`** — 런처 패치가 `kubejs/` 를 지워도 유지됩니다
  (`SkillTab_Client_v1.js` 의 `raks_skill_keys.json` 과 같은 이유).
* 사본: `kubejs/config/esc_menu_prefs.json` — 읽을 때는 루트 → 이 파일 순으로 찾습니다.
* KubeJS 클래스 필터가 `java.io/java.nio` 를 막기 때문에 `org.apache.commons.io.FileUtils` 로 읽고 씁니다.
* 파일에 없는 새 메뉴 ID 는 기본 순서 끝에 자동 추가, 사라진 ID 는 무시, 깨진 JSON 이면 기본값.

## 동작 · 키

| 누르는 것 | 하는 일 |
|---|---|
| 타일 클릭 | 창을 닫고 명령/훅 실행 |
| 타일 길게 누르기 | 순서 편집 모드 |
| `계속하기` · `X` · **ESC** | 창 닫고 게임으로 (`mc.setScreen(null)`). 검색 중이면 검색 닫기, 편집 중이면 편집 끝내기, 확인 모달이면 닫기 |
| `설정` | 바닐라 설정 화면 (`OptionsScreen(lastScreen, options)`) — 닫으면 이 메뉴로 |
| `사운드` | `global.RaksAudio.cli.open(this)` — RAKS 사운드 믹서(`docs/audio-mixer.md`) 열고, 닫으면 이 메뉴로. 없으면 안내만 |
| `HUD 편집` | `global.HudEdit.open()` (HudEdit_Client_v1.js · F12 와 같은 편집 모드). 아직 없으면 안내만 |
| `우편함` | `/우편함` |
| `채팅` | 바닐라 채팅 입력창 (`new ChatScreen('')`, Chat_Client 탭 UI 유지) |
| `나가기` | 확인 모달 → `나가기` 면 `mc.disconnect(new TitleScreen())`. 싱글 플레이면 문구가 바뀜 |
| **TAB** 또는 **F1** | HUD 숨기기 켜고 끄기 (`mc.options.hideGui`) |

## 구현 메모 (다음에 고칠 때)

* **검정 사각형 방지**: 모든 `blit` 은 `txBlitUV` 안에서 `blendBegin()` →
  `RenderSystem.enableBlend()` · `defaultBlendFunc()` · `setShaderColor(1,1,1,1)` → `g.blit(...)` →
  `finally blendEnd()`(원래 셰이더 색 복원 + 바닐라 GUI 기본 블렌드)로 감쌉니다.
  NeoForge 1.21.1 에서 GL_BLEND 가 꺼진 채 blit 하면 반투명 PNG 가 불투명 검정 사각형이 됩니다
  (RpgHud_Client_v1.js 1.5.39 사고와 같은 방어). 텍스처가 없거나 blit 이 실패하면 그 조각만 반투명 `fill` 폴백.
* **배경**: `renderBackground(g,mx,my,pt){}` 로 비우고 `render()` 첫머리에서 `super$renderBackground` 를 **한 번만**
  부릅니다 (현행 Pause_Client · Menu_Client · Codex_Client 와 같은 인게임 검증 경로). 그 위에 반투명 비네트
  `fillGradient(0x14060A10 → 0x4D060A10)` 만 얹습니다 — 완전 불투명 검정으로 덮지 않습니다.
  `super$renderBackground` 가 실패한 경우에만 `0x99080C12` 폴백 fill.
* `ScreenEvent$Opening` 에서 `PauseScreen` 만 골라 취소하고, 다음 틱에 이 창을 엽니다.
  `ScreenEvent$MouseButtonPressed$Pre` 와 JavaAdapter `mouseClicked` 두 길로 클릭을 받되 120ms 중복 가드를 둡니다.
* 드래그는 JavaAdapter `mouseDragged`/`mouseReleased` 로 받고, 놓친 릴리스는 render 첫머리에서 GLFW 버튼 상태로 보정합니다.
* 좌표·크기는 `Pause_Client_v1.js` 상단 `G` · 색은 `COL` · 텍스처는 `TEX`/`TEX_PX` (PNG 실제 픽셀과 1:1).
  텍스처를 바꾸면 `gen_textures.py` → `TEX_PX` → `esc_a_qa/run_qa.py` 순서로 맞춰야 합니다.
* 검사: `python3 esc_a_qa/run_qa.py` — 정적(Rhino 구문·린트) · 자산(RGBA·해상도·검정 비율) · 동작 2259 assert ·
  blit 직전 blend 상태 4307회 전수 · 재시작 로드. `python3 esc_a_qa/preview.py` — 실제 draw op 재합성 프리뷰.
* FancyMenu 가 아니라 KubeJS 인 이유: FancyMenu 3.11.2 의 `pause_screen` 명령 실행 액션은
  통합 서버(`getSingleplayerServer()`)가 있어야만 동작해 전용 서버(raks.kro.kr)에서는 아무 일도 하지 않습니다.
