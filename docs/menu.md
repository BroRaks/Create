# 🧭 메뉴 · 8탭 사이드 독 · 능력치 · 스킬 · 도감 (Menu v1.1 · 2026-12-22)

인벤토리 통합 UI의 왼쪽 사이드 독을 **9탭 → 7탭**으로 줄이고, 기존 `랭킹` 자리에
**`메뉴` 화면**을 새로 만들었다. 출석 · 랭킹 · 거래소 · 우편함 · 지도는 메뉴 안으로 옮겼고,
`지도`는 RRPG **대륙지도** 하나로 통일했다.

2026-12-22 형락님("인벤토리 사이드에 능력치 아래에 스킬탭 만들자") — **능력치 아래에 전용 `스킬` 탭**을
추가해 **8탭**이 되었다. 스킬 탭은 `SkillTab_Client_v1.js` (별도 문서 `docs/skill-tab.md`)가 그린다.

**2027-01-01 — 모험/보스 월드 8탭 = 모험상점 포함 (`tabsForDim`)** — 모험가 마을 상인 NPC 3명을 없애고
모험 상점을 통합(`docs/rpg-shop.md`, 시안 RS-A)하면서, `Menu_Shared_v1.js` 에 `tabsForDim(dim)` 이 생겼다.
- **모험/보스 월드**(`kubejs:rrpg` · `kubejs:rrpg_boss`) — `캐릭터 · 능력치 · 스킬 · 생활 · 모험상점 · 파티 · 도감 · 메뉴` (8탭).
  `adventureshop` 은 `ADVENTURE_SHOP_TAB`(라벨 `모험상점` · 글리프 `coinbag`)이며 누르면 `Menu_Client.openAdventureShopTab()` → `RpgShop.cli.requestOpen()`(`rpgshop:req`).
  모험 월드에서는 `shop`(생활 상점)·`fishing` 이 숨는다(`isTabHiddenInDim`).
- **생활 월드**(그 밖의 차원) — 기존 7탭 `캐릭터 · 생활 · 상점 · 낚시 · 파티 · 도감 · 메뉴` 그대로(서로 격리 · `stats`/`skill`/`adventureshop` 숨김).
- 화면 8개의 `openTabById` 라우팅(`Mail` · `Exchange` · `Party` · `Profile` · `Ranking` · `VoiceGroup` · `Shop_Client_v21` · `Map_Client`)에 `adventureshop` 분기를 추가했다.

## 1. 왼쪽 8탭 사이드 독

| # | 라벨 | id | 아이콘(glyph) | 여는 화면 |
|---|---|---|---|---|
| 1 | 캐릭터 | `character` | `knight` | 인벤토리 / 프로필 |
| 2 | 능력치 | `stats` | `crest` | 능력치 화면 (Menu_Client) |
| 3 | 스킬 | `skill` | `skill` | 스킬 탭 (`SkillTab_Client_v1.js`) |
| 4 | 생활 | `life` | `sprout` | 생활 수첩 (`Life_Client_v19.js`) |
| 5 | 상점 | `shop` | `coinbag` | 상점 (`Shop_Client_v21.js`) |
| 6 | 파티 | `party` | `party` | 파티 (`Party_Client_v2.js`) |
| 7 | 도감 | `codex` | `book` | 도감 화면 (`Codex_Client_v1.js`) |
| 8 | 메뉴 | `menu` | `gear` | 메뉴 화면 (`Menu_Client_v1.js`) |

* 탭 정의의 단일 기준은 `kubejs/startup_scripts/Menu_Shared_v1.js` 의 `TABS` 이고,
  각 화면 스크립트는 같은 8항목 배열을 그대로 갖는다.
* `skill` 글리프는 `life_parchment/icons.png` 의 빈 칸 `(288,192)` 48×48 셀에 새로 그린 금테 남보라 마력 별 문장이다(기존 탭과 같은 48×48 아틀라스 셀 → 16px 독·18px 머리띠에서 같은 화질).
* 탭 한 칸 **48×28 · 간격 2(step 30)**. 세로 배치는 2026-12-20 형락님 지시("사이드도 맨위에부터
  시작하고 메뉴만 제일아래로")대로 — **위 7탭(캐릭터·능력치·스킬·생활·상점·파티·도감)은 창 맨 위 14px 에서
  시작**하고, **마지막 `메뉴` 탭 1개만 창 맨 아래 14px 에 고정**한다.
  * 위 7탭: `y = 14 + i×30` (i=0..6) → 14..42 · 44..72 · 74..102 · 104..132 · 134..162 · 164..192 · 194..222
  * 메뉴 탭: `y = 창높이 − 14 − 28`
  * 창 높이별 — 302: 메뉴 260..288 (도감↔메뉴 38px) · 316: 274..302 (52px) · 340: 298..326 (76px) ·
    인벤토리 프레임 268: 226..254 (compact 로 줄여 맞춤)
  * 공용 계산 헬퍼: `Menu_Shared_v1.js` 의 `DOCK_TOP(14)` · `DOCK_BOTTOM(14)` ·
    `dockTabY(index, h)` · `dockTabRects(h)` (각 화면 스크립트도 같은 상수 `DOCK_TOP`/`DOCK_BOTTOM`,
    `DOCK_MENU_Y` 로 같은 위치를 계산한다. 값(14px)을 바꿀 때는 12개 화면 스크립트의 상수를 함께 고친다.)
  * `Life_Client_v19` 인벤토리·수첩은 프레임이 짧아지면(작은 화면) 위아래 여백을 먼저 4px 까지 줄이고,
    그래도 모자라면 간격·탭 높이를 줄여(compact) 8탭이 모두 들어오게 한다.
* **활성 탭** — 메뉴로 옮긴 서브 화면(출석 · 랭킹 · 거래소 · 우편함 · 그룹 보이스 · 옛 지도 창)은
  왼쪽 독에서 **`메뉴` 탭이 활성**(세이지 올리브)으로 보인다. 캐릭터=프로필, 스킬=스킬 탭, 생활=생활 수첩,
  상점, 파티, 도감은 각자 탭이 활성이다.
* 바뀐 클라이언트 스크립트 (12개): `Life_Client_v19`, `Profile_Client_v31`, `Shop_Client_v21`,
  `Exchange_Client_v1`, `Mail_Client_v1`, `Party_Client_v2`, `Attendance_Client_v1`,
  `Ranking_Client_v1`, `VoiceGroup_Client_v1`, `Map_Client_v1`, `RRPG_Map_Client_v1`, `Codex_Client_v1`.
* **사이드 탭 반응(개선 7 · 2026-12-22)** — 탭을 누르면 각 화면이 `MenuCore.markTabSwitch()` 로 전환을 표시하고,
  `Menu_Client` 는 자기 화면(메뉴·능력치·안내)을 새로 만들지 않고 `reuseScreenFor(kind)` 로 종류만 바꿔 쓴다.
  `SkillTab_Client` 는 Screen 객체를 한 번 만들어 캐시해 다시 쓴다. 탭 전환일 때는 '열림' 소리를 건너뛰어
  닫혔다 다시 열리며 깜빡이는 느낌과 소리 겹침을 줄였다.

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
| | 마이크 설정 | Plasmo Voice 음성 설정 화면 (`VoiceGroupShared.cli.openVoiceSettings()` → `VoiceScreens.INSTANCE.openSettings(inst)`) — 예전 `C` 단축키에서 옮김. 열지 못하면(모드 없음·예외) 메뉴 아래 줄에 붉은 안내를 4.5초 보여 준다 |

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

* **능력치** (2026-12-24 2차 리뉴얼) — 왼쪽: RPG 레벨·경험치 바 · 남은 스탯 포인트와 스탯 4행 `-`/`+` 분배 · 직업/패시브 · 전직 줄 · `[되돌리기]` `[적용]`.
  오른쪽 위: **전투력** 엠블럼 카드(장비/스탯/레벨 몫 표기) · 오른쪽 아래: **능력치** 2열 그리드 4행 — 최대 체력·공격력·방어력·공격 속도 / 치명타 확률·치명타 피해·쿨타임 감소·이동 속도(마나 직업은 마나 행 추가).
  - **직업별 스탯 상승량** (`RpgLevel.JOB_STAT` · 실효 스탯 1포인트당 · 법사 str 칸은 이름만 **`지능`**):
    전사 `힘` 공격 +0.68 · `체력` HP +1.2/방어 +0.12 · `민첩` 공속 +1.0% · `행운` 치명 +0.4% /
    도적 `힘` +0.25 · `체력` HP +0.7 · `민첩` 공격 +0.25·공속 +1.3%·치명 +0.35% · `행운` 치명 피해 +1.2% /
    궁수 `힘` +0.25 · `체력` HP +0.7 · `민첩` 활 공격력 +0.3·공속 +1.1% · `행운` 치명 +0.8%·치명 피해 +1% /
    법사 `지능` 마법·스킬 공격력 +0.66·최대 마나 +3.5·쿨감 +0.4% · `체력` HP +0.65 · `민첩` 공속·캐스팅 +1.2% · `행운` 치명 +0.5%·마나 회복 +0.15.
  - **상시 설명 없음** — 스탯 행 위에 마우스를 올리면 호버 툴팁으로 1포인트당 효과와 쉬운 말 소프트캡(`Lv.23 기준 · 33까지 100% / 34~66은 50% · 67부터 25%`)을 보여 준다.
  - **2단계 적용** — `+`/`-` 는 클라 임시 대기(pending)만 바꾸고 `[되돌리기]` 로 0으로 원복 · `[적용]` → `적용할까요?` 확인 모달 → `[확인]` 때만 `rpg:request { act:'alloc_batch', stat:'str=2,vit=1,agi=0,luk=0' }` 를 보낸다(서버가 남은 포인트·최소 0·정수 재검증).
  - **적용 전 변화량 미리보기** — 임시 배분 중이면 전투력과 각 능력치 옆에 초록 `+N`(감소는 빨강).
  - **실제 전투 연동** — 서버 `RpgLevel.statEffects`(공유)로 공격력·HP·공속 모디파이어, `RpgGearStats` 방어력 합산, `RpgAccessory` 통합 치명타(확률·피해)·쿨감·마나 회복, `RpgJob`/`RpgMageCast` 마나·캐스팅 속도가 같은 값을 쓴다.
  - 전투력 = 공격력×280 + 방어력×90 + 레벨×60 + 스탯 보너스(체력×5 · 공속×1000 · 치명×1000 · 치명 피해×500 · 쿨감×1000 · 캐스팅×500 · 최대 마나×1 · 마나 회복×10) — 보스 던전 `내 전투력`과 같은 `RpgBossSpore.powerOf/statPower/atkStat/defStat`.
  - 아이콘/버튼: `assets/kubejs/textures/gui/stat_icons/*.png` 15종(올리브 메달리온) · `stat_buttons/*.png` 11종(+/- 3상태 · 되돌리기/적용 9조각 판) — `stat_icons_art/build.py` · `build_buttons.py`.
  - 전직 줄/창: 첫 전직은 무료, 이미 전직한 뒤 다른 전직으로 바꿀 때 **전직 초기화권 1장** 필요(전직 창에 보유 수 표시).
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
