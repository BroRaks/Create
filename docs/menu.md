# 🧭 메뉴 · 7탭 사이드 독 · 능력치 · 도감 (Menu v1 · 2026-12-20)

인벤토리 통합 UI의 왼쪽 사이드 독을 **9탭 → 7탭**으로 줄이고, 기존 `랭킹` 자리에
**`메뉴` 화면**을 새로 만들었다. 출석 · 랭킹 · 거래소 · 우편함 · 지도는 메뉴 안으로 옮겼고,
`지도`는 RRPG **대륙지도** 하나로 통일했다.

## 1. 왼쪽 7탭 사이드 독

| # | 라벨 | id | 아이콘(glyph) | 여는 화면 |
|---|---|---|---|---|
| 1 | 캐릭터 | `character` | `knight` | 인벤토리 / 프로필 |
| 2 | 능력치 | `stats` | `crest` | 능력치 화면 (Menu_Client) |
| 3 | 생활 | `life` | `sprout` | 생활 수첩 (`Life_Client_v19.js`) |
| 4 | 상점 | `shop` | `coinbag` | 상점 (`Shop_Client_v21.js`) |
| 5 | 파티 | `party` | `party` | 파티 (`Party_Client_v2.js`) |
| 6 | 도감 | `codex` | `book` | 도감 화면 (Menu_Client — 준비 중 안내) |
| 7 | 메뉴 | `menu` | `gear` | 메뉴 화면 (`Menu_Client_v1.js`) |

* 탭 정의의 단일 기준은 `kubejs/startup_scripts/Menu_Shared_v1.js` 의 `TABS` 이고,
  각 화면 스크립트는 같은 7항목 배열을 그대로 갖는다.
* 탭 한 칸 **48×28 · 간격 2(step 30)**. 세로 배치는 2026-12-20 형락님 지시("사이드도 맨위에부터
  시작하고 메뉴만 제일아래로")대로 — **위 6탭(캐릭터·능력치·생활·상점·파티·도감)은 창 맨 위 14px 에서
  시작**하고, **마지막 `메뉴` 탭 1개만 창 맨 아래 14px 에 고정**한다.
  * 위 6탭: `y = 14 + i×30` (i=0..5) → 14..42 · 44..72 · 74..102 · 104..132 · 134..162 · 164..192
  * 메뉴 탭: `y = 창높이 − 14 − 28`
  * 창 높이별 — 302: 메뉴 260..288 (도감↔메뉴 68px) · 316: 274..302 (82px) · 340: 298..326 (106px) ·
    인벤토리 프레임 268: 226..254 (34px)
  * 공용 계산 헬퍼: `Menu_Shared_v1.js` 의 `DOCK_TOP(14)` · `DOCK_BOTTOM(14)` ·
    `dockTabY(index, h)` · `dockTabRects(h)` (각 화면 스크립트도 같은 상수 `DOCK_TOP`/`DOCK_BOTTOM`,
    `DOCK_MENU_Y` 로 같은 위치를 계산한다. 값(14px)을 바꿀 때는 11개 스크립트의 상수를 함께 고친다.)
  * `Life_Client_v19` 인벤토리·수첩은 프레임이 짧아지면(작은 화면) 위아래 여백을 먼저 4px 까지 줄이고,
    그래도 모자라면 간격·탭 높이를 줄여(compact) 7탭이 모두 들어오게 한다.
* **활성 탭** — 메뉴로 옮긴 서브 화면(출석 · 랭킹 · 거래소 · 우편함 · 그룹 보이스 · 옛 지도 창)은
  왼쪽 독에서 **`메뉴` 탭이 활성**(세이지 올리브)으로 보인다. 캐릭터=프로필, 생활=생활 수첩,
  상점, 파티는 각자 탭이 활성이다.
* 바뀐 클라이언트 스크립트 (10개): `Life_Client_v19`, `Profile_Client_v31`, `Shop_Client_v21`,
  `Exchange_Client_v1`, `Mail_Client_v1`, `Party_Client_v2`, `Attendance_Client_v1`,
  `Ranking_Client_v1`, `VoiceGroup_Client_v1`, `Map_Client_v1`.

## 2. 메뉴 화면 (`Menu_Client_v1.js`)

참고 사진의 2분할 구조 — 왼쪽은 분류별 4열 아이콘 카드, 오른쪽은 `켜고 끄기` 스위치 목록.
디자인은 다른 화면과 같은 **다크 베이지 & 세이지 올리브(#506B3E)** 팔레트이고,
텍스처는 `life_parchment/(frame·widgets·icons)` · `voicegroup_parchment/icons.png` ·
`party_parchment/toggle_*` 를 그대로 쓴다 (없으면 fill 폴백). 설계 좌표 **608×316 =
[왼쪽 7탭 독 48] + [창 560×316]**, 화면이 작으면 통째로 축소(k)한다.

### 왼쪽 카드 (모두 실제 동작)

| 분류 | 카드 | 동작 |
|---|---|---|
| 소통 · 경제 | 우편함 | `/우편함` |
| | 출석 | `/출석` |
| | 거래소 | `/거래소` |
| | 랭킹 | `/랭킹` |
| 이동 · 모험 | 지도 | RRPG 대륙지도 — `global.RRPGWorld.cli.open()` (없으면 `/대륙지도`) |
| | 영토 보호 | `/청크` |
| | 그룹 보이스 | `global.VoiceGroupShared.cli.requestOpen()` (없으면 `/그룹`) |
| | 이름변경 | `/이름변경` |
| 안내 · 기타 | 서버 안내 | 같은 창에서 서버 규칙 안내 화면 (뒤로가기 `← 메뉴로`) |
| | 조작 안내 | 같은 창에서 단축키 · 명령어 안내 화면 |
| | ESC 메뉴 | 일시정지 메뉴 (`PauseScreen` → `Pause_Client_v1` 이 가로챔) |
| | 마이크 설정 | Plasmo Voice 음성 설정 화면 (`VoiceGroupShared.cli.openVoiceSettings()` → `VoiceSettingsScreen`) — 예전 `C` 단축키에서 옮김 |

### 오른쪽 `켜고 끄기` — 실제로 동작하는 설정 5종

| 설정 | 종류 | 실제 효과 |
|---|---|---|
| 청소 알림음 | 켬/끔 | `ItemCleanup_Server` 가 카운트다운 소리를 낼지. `menu:pref` 로 서버 `persistentData['raks_menu_cleanupSound']` 에 저장 |
| 청소 배너 | 켬/끔 | `ItemCleanup_Client` 가 화면 아래 배너를 그릴지 (`MenuCore.cfgInt('cleanupBanner')`) |
| 채팅 기본 탭 | 전체→파티→시스템 순환 | `Chat_Client` 의 기본 탭 (`chatSetTab` 다리 · 로그인 첫 틱에 적용) |
| 겹친 키 자동 정리 | 켬/끔 | `HotkeyLayout_Client` 가 접속 때 겹치는 단축키를 정리할지 |
| JEI 자동 숨김 | 켬/끔 | `JeiToggle_Client` 가 월드 입장 때 JEI 목록을 끌지 (열 수 상한은 그대로) |

* 설정은 게임 폴더 **`config/.raks-menu-v1.txt`** (`key=value` 한 줄씩)에 저장되고 바꾸는 즉시 적용된다.
* 로그인할 때 `청소 알림음` 값을 `menu:pref` 로 서버에 한 번 동기화한다.

### 같은 파일이 그리는 다른 화면

* **능력치** — 현재 플레이어의 기본 스탯 6종(최대 체력 · 방어력 · 공격력 · 이동 속도 · 공격 속도 · 행운)을
  실제 능력치 API(`Attributes`)에서 읽어 보여 준다. 못 읽으면 `—`.
* **도감** — "도감은 준비 중입니다" 안내 (몬스터 · 장비 · 재료 표식).
* **서버 안내 / 조작 안내** — 실제 서버 규칙과 단축키(백틱 그룹 보이스 · G · P · T · N · J/H · ESC · /메뉴).

### 여는 법

* 왼쪽 7탭 독의 **`메뉴`** 탭 (기존 `랭킹` 자리)
* **`/메뉴`** 명령 — `Menu_Server_v1.js` 가 `menu:open` 패킷을 보내 클라가 연다
* 각 화면의 왼쪽 독에서 다른 탭을 누르면 `global.MapCore.cli.tapTab(id)`(Life_Client) 또는
  `global.MenuCore.cli.openTab(id)`(Menu_Client) 로 이어서 이동한다.

## 3. 지도 → 대륙지도 통일 (2026-12-20 v6: 인벤 통합 「시작의 섬」 자연형 4구역 지도 — `rrpg-continent.md`)

* 메뉴의 `지도` 카드 → `RRPGWorld.cli.open()` (RRPG 대륙지도)
* `/지도` (`Map_Server_v1.js`) → `RRPGWorld.srv.openMap(player)` (RRPG_Portal_Server 가 놓은 다리) 로 대륙지도
* 기존 각 화면의 `openMapTab` / `map` 분기 → `RRPGWorld.cli.open()` → 없으면 `/대륙지도`
* 옛 `Map_Client_v1.js`(타일 지도)는 7탭 독만 맞춰 두었고, 일반 지도 경로에서는 더 이상 열지 않는다.

## 4. 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/Menu_Shared_v1.js` | **신규 (게임 재시작 필요)** — 7탭 · 카드 · 설정 정의 · 채널(`menu:pref`/`menu:open`) · `global.MenuCore` 그릇 |
| `kubejs/server_scripts/Menu_Server_v1.js` | **신규** — `/메뉴` 명령 · `menu:pref` 설정 저장 |
| `kubejs/client_scripts/Menu_Client_v1.js` | **신규** — 메뉴 · 능력치 · 도감 · 서버 안내 · 조작 안내 화면 · 설정 파일 · 다리 (2026-12-21 `마이크 설정` 카드 추가) |
| `kubejs/client_scripts/VoiceSettingsKey_Client_v1.js` | **신규 (2026-12-21)** — Plasmo Voice `key.plasmovoice.settings` 마인크래프트 키매핑이 `C` 면 실행 중 한 번 `unknown` 으로 풀고 `options.txt` 를 저장 (C 단축키 제거) |
| `client_scripts/{Chat,ItemCleanup,HotkeyLayout,JeiToggle}_Client_*.js` | 설정 연동 (채팅 기본 탭 · 청소 배너 · 겹친 키 · JEI) |
| `server_scripts/ItemCleanup_Server_v1.js` | 청소 알림음 끔(`raks_menu_cleanupSound=0`)이면 소리 건너뜀 |
| `client_scripts/{Life,Profile,Shop,Exchange,Mail,Party,Attendance,Ranking,VoiceGroup,Map}_Client_*.js` | 7탭 배열 · 활성 탭 · 새 화면 이동 |
| `server_scripts/Map_Server_v1.js` · `RRPG_Portal_Server_v1.js` | `/지도` → 대륙지도 (`SRV.openMap`) |

## 5. QA

```
KJ_PACK=work/Create_menu7/pack/kubejs python3 menu7_qa/run_qa.py     # 408/408 PASS
KJ_PACK=work/Create_menu7/pack/kubejs python3 audit_qa/run_all.py    # 9/9 PASS
python3 menu7_qa/preview.py all                                      # 미리보기 (downloads/Menu_7탭_미리보기*.png)
```
