# 🗺️ RRPG 시작의 섬 — 방문 기록 · 워프 · 인벤 통합 고퀄 지도 UI (v5 단일 섬)

2026-12-20 v5 개편: 다중 대륙 섬 8곳과 부속 섬 8곳을 없애고 **시작의 섬 1개(반경 580 · 5구역)** 로 단일화했으며,
지도를 전체 화면에서 **인벤토리 통합 UI 틀(512×302 + 왼쪽 7탭 독)** 안으로 옮기고 실제 섬 지형을 1:1 로 구운 고퀄 PNG 로 바꿨습니다.
(기존 파일 이름 `RRPG_Continent_Server_v1.js` · `RRPG_Map_Client_v1.js` · `CH.STATE = rrpg:map_state` · `CH.ACT = rrpg:map_act` · `SRV.openMap` 은 호환을 위해 그대로 유지합니다.)

## 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RRPG_World_Shared_v1.js` | 단일 섬 `STARTER` · 11 POI · `ZONES`(0~5) · `MAP`(1024px · 월드 [-640,640] · 0.8px/블록 · 뷰 512×302) · `worldToTex`/`texToWorld`/`projectWorld` · `parseVisited`/`visitedCsv` · `inSafeZone` · `starterBossArenaFloorY` |
| `server_scripts/RRPG_Continent_Server_v1.js` | 단일 섬 다리 — `srv.isIslandBuilt` · `srv.ensureIsland` · `srv.buildIsland` · `srv.isInSafeZone` · `srv.rescueTarget` · `srv.islandHeightAt` (다른 섬은 항상 false) |
| `server_scripts/RRPG_Portal_Server_v1.js` | 상태 패킷 · 방문 기록(20틱 · 반경 14) · 워프(마을/포탈/방문지) · 길 안내 시작·도착·중지 · 모험가 포탈 우클릭 귀환 · `/대륙지도`·`/RRPG지도`·`/rrpg지도` · `/RRPG포탈 초기화` |
| `client_scripts/RRPG_Map_Client_v1.js` | 인벤 통합 지도 UI (`W.cli.open/close/state` · `W.cli.ping` 은 NavPing) |
| `client_scripts/RRPG_NavPing_Client_v1.js` | 3D 위치 핑 HUD — `W.cli.state().nav {on,poi,x,z,name}` · `dim` 을 그대로 읽음 |
| `assets/kubejs/textures/gui/rrpg_map/` | `starter_map.png`(1024×1024 · `.mcmeta` blur) · `marker_{village,hunt,boss,portal,player,flag}.png`(16×16) — `tools/rrpg_map_art/gen_map.py`(작업 기록: `/workspace/rrpg_map_art/gen_map.py`)로 공용 지형 함수를 직접 샘플링해 생성 |
| `assets/kubejs/textures/gui/life_parchment/` | 메뉴·생활 화면과 같은 다크 베이지 & 세이지 올리브 프레임(`frame.png` · `widgets.png` · `icons.png`) |

## 섬 · POI （총 11개）

| id | 이름 | 좌표 | 구간 | 권장 레벨 |
|---|---|---|---|---|
| `starter:village` | 모험가 광장 | (-350, 290) | 안전지대 (0) | — |
| `starter:portal` | 모험가 포탈 | (-320, 290) | 안전지대 (0) | — |
| `starter:hunt1` | 해안 초원 | (-251, 155) | 1구역 | Lv.1~4 |
| `starter:hunt2` | 벚꽃 해안 | (-193, 396) | 1구역 | Lv.1~4 |
| `starter:hunt3` | 자작나무 숲길 | (-77, 155) | 2구역 | Lv.5~9 |
| `starter:hunt4` | 참나무 숲과 바위 지대 | (-48, -10) | 2구역 | Lv.5~9 |
| `starter:hunt5` | 어두운 이끼 숲 | (106, -68) | 3구역 | Lv.10~14 |
| `starter:hunt6` | 호박 늪지대 | (87, -271) | 3구역 | Lv.10~14 |
| `starter:hunt7` | 잿빛 바위 고원 | (280, -193) | 4구역 | Lv.15~20 |
| `starter:hunt8` | 고대 폐허 | (230, -220) | 4구역 | Lv.15~20 |
| `starter:boss` | 유적의 수호자 | (377, -319) | 보스 구역 (5) | Lv.20 |

- 구역 (광장에서의 거리 d): 안전지대 0~30(+캠프) · 1구역 30~300 · 2구역 300~520 · 3구역 520~760 · 4구역 760~900 · 보스 구역 900~.
- `CONTINENTS` 는 `all`(시작의 섬 1) + `starter` 두 항목뿐입니다. `sakura_mushroom` 등 옛 테마 섬은 존재하지 않습니다.
- POI 필드: `id·type·name·desc·zone(0~5)·zoneName·lvMin·lvMax·lvText·x·z·dx·dz·mx·my` — `mx,my` 는 1024 텍스처 픽셀 = `(월드 + 640) × 0.8`.

## 포탈 해금 → 방문 기록 · 워프

- **단일 섬** — 'starter' 는 항상 열려 있습니다(옛 `rrpg_unlocked_islands` CSV 는 호환용 `unlocked` 필드로만 전송).
- **방문 기록** `rrpg_visited_pois` (CSV): RRPG 차원에서 20틱마다 확인, 플레이어가 POI 반경 14블록 안이면 기록하고 상태를 다시 보냅니다.
- **워프 가능 조건**:
  - 모험가 광장(`village`) · 모험가 포탈(`portal`) — 언제든.
  - 사냥터 · 보스 — **한 번 가 본(방문 기록이 있는) 곳만**. 미방문이면 서버가 거부: `한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.` (클라는 같은 문구를 빨간 상태 줄로 보여 주고 [이동] 을 비활성).
- **워프 처리** (`rrpg:map_act {act:'warp', poi}`): `execute in kubejs:rrpg run tp <player> <x+0.5> <y> <z+0.5> 0 0`
  - 마을/포탈 y=65 · 사냥터 `starterHeightAt(x,z)+1` · 보스 `starterBossArenaFloorY()+1`(투기장 바닥 위).
  - 생활 월드에서 워프하면 `rrpg_return_pos` 에 복귀 좌표 저장(이후 `/생활월드` 로 복귀).
- **모험가 포탈**: 광장 동쪽 출구 `chiseled_stone_bricks`(포탈 (-320,290) 반경 5.5) 우클릭 → 광장 중앙으로 귀환 + 안내.
- **/RRPG포탈 초기화** (OP · 권한 2): 방문 기록·길 안내를 비웁니다.

## 길 안내

- `rrpg:map_act {act:'nav', poi}` → `rrpg_nav_target` 에 `poi|x|z|name` 저장, `🧭 [이름] 길 안내를 시작했어요. 화면의 위치 핑을 따라가세요.`
- 20틱마다 목표까지 수평 거리 ≤ 6(`NAV_DONE_R`)이면 자동 완료: `🧭 [이름] 도착!` 액션바 + 메시지 + 완료음 + 저장 해제.
- `{act:'nav_stop'}` → 중지. 다른 차원으로 나가면 메시지 없이 자동 해제 + 상태 전송.
- 방향·거리·화면 밖 화살표는 클라 HUD `RRPG_NavPing_Client_v1.js` 가 `W.cli.state().nav` 로 그립니다.

## 통신 프로토콜

| 채널 | 방향 | 필드 |
|---|---|---|
| `rrpg:map_state` | 서버 → 클라 | `ver` · `open`(1이면 지도 열기) · `msg` · `msgOk` · `dim` · `unlocked` · `built` · `visited`(CSV) · `zone`(0~5) · `px,py,pz,yaw` · `cur` · `nav`(poi id 또는 '') · `navX,navZ,navName` |
| `rrpg:map_act` | 클라 → 서버 | `act`: `open` · `refresh` · `warp` · `nav` · `nav_stop` + `poi` |

- 지도 UI 는 열려 있는 동안 2.5초마다 `refresh` 를 보내 방문 기록·위치를 갱신합니다.
- `global.RRPGWorld.srv.openMap(player)` · 명령어 `/대륙지도`(이하 별칭) · 메뉴·생활·상점·파티·우편·랭킹·거래·프로필·보이스 화면의 지도 버튼이 모두 `/대륙지도` 또는 `srv.openMap` 으로 이 지도를 엽니다.

## 지도 UI (`RRPG_Map_Client_v1.js`)

### 틀 — 인벤토리 통합 512×302 + 왼쪽 7탭 독
- 설계 좌표 **560×302** = 왼쪽 독 48 + 창 512×302 (`life_parchment/frame.png` 9-슬라이스 + 그림자). 화면이 작으면 균일 축소(k≥0.45, 640×360 → k=1 · 480×270 → k≈0.836) 후 가운데 정렬.
- 독: `MenuCore.dockTabRects(302)` 자리 — 위 6탭(캐릭터·능력치·생활·상점·파티·도감) y=14+i×30, 아래 고정 **메뉴 탭 활성**(y=260 · 4px 돌출 · `tab_on`). 다른 탭 클릭 → `MenuCore.cli.openTab(id)`(없으면 닫기). 활성 메뉴 탭은 무동작.
- 머리띠: 지도 아이콘(`icons.png`) + **시작의 섬** + `모험 지도 · 5구역 · 11개 장소` + ✕ 닫기(`close0/close1`).
- 뷰포트 `492×222` (창 기준 10,42) · 하단 범례 띠 `492×30` · 뷰포트 위쪽 **구역 안내 띠**(높이 26: 5구역 색 칩 + 현재 구역 이름·권장 레벨).

### 고퀄 1:1 지도 텍스처
- `starter_map.png` 1024×1024 — 월드 `[-640,640]` (1.25블록/px) 을 공용 지형 함수로 직접 샘플링: 해안 수심 그라데이션(6단) · 물결 · 포말 · 해변 · 절벽 · 등고선 음영(5 높이 단위) · 구역 색(초원/숲/이끼/잿빛 고원/심층암) · 구역 경계 점선 · 도로 · 연못·개울·다리 · 광장 고리·분수·상점 터·랜턴 기둥·벚꽃나무·캠프 · 관문 4 · 보스 투기장 고리·별 상감·기둥 · 보초탑·유적 제단 · 잭오랜턴 · 구역별 캐노피·벚꽃 군락.
- 표시: `g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, 1024, 1024)` 로 보이는 영역만 잘라 그림. 텍스처 밖 좌우 여백은 가장자리 바다 1px 열을 늘려 이어 붙여(seamless) 바다가 끊기지 않습니다. 텍스처가 없으면 단색 바다 + 초록 원 폴백.
- 줌 5단계 `[1.0, 1.5, 2.2, 3.2, 4.6]`(뷰포트 높이 기준), 초기 1.0 = 섬 전체. 커서 기준 휠 줌(`mouseScrolled`) · `+`/`-` 키 · 드래그 이동 · `R` 초기 시점. 카메라는 텍스처 밖으로 나가지 않게 클램프.

### 마커 · 라벨 · 핀
- 마커 PNG 16×16(보스 18): 마을(금)·사냥터(초록 X)·보스(붉은 해골)·포탈(보라)·내 위치(파란 핀)·길 안내 깃발. 화면 좌표 = `worldToScreen(poi.x, poi.z)`, 뷰포트 밖이면 생략. 호버·선택 시 모서리 브래킷.
- 라벨: 겹침 회피 배치. 1배율에서는 주요 장소(마을·보스·포탈·호버·길 안내)만, 확대하면 사냥터 이름까지. 검은 4방향 외곽선 + 흰 글씨.
- 구역별 색, 마을 옅은 후광.
- 길 안내가 켜져 있으면 내 위치 → 목표 점선(금색 점) + 목표 위 깃발.
- `W.cli.state()` 가 NavPing 계약(`nav{on,poi,x,z,name}`, `dim`, `px/pz`, `zone`, `visited`)을 그대로 제공.

### 호버 · 클릭 팝업 (KubejsRPG 스타일)
- 호버: 짙은 남색 툴팁 — 이름 + `적정 레벨 Lv.x~y`(마을·포탈은 `lvText`).
- 클릭(또는 마커 더블클릭): 뷰포트 아래 가운데 **양피지 팝업**(306×78, 정보 보기 시 92):
  - 제목 줄: 마커 아이콘 + 이름 … `적정 레벨 Lv.x~y`
  - 상태 줄: 마을·포탈 `안전지대 — 언제든 바로 이동할 수 있습니다` / `우클릭하면 광장 중앙으로 돌아오는 귀환 포탈입니다` · 방문한 사냥터 `방문 완료 — 바로 이동할 수 있습니다`(세이지) · 미방문 사냥터 `한 번 가 본 뒤부터 이동할 수 있습니다`(빨강)
  - 버튼 4개: **취소** · **정보**(설명·구역·좌표 2줄 토글, 금색 활성) · **길 안내**(세이지 강조) · **이동**(미방문이면 회색 비활성)
- 동작: 취소=닫기 · 길 안내=`nav` 요청 후 닫기 · 이동=`warp` 요청 후 닫기(미방문은 요청 없이 잠금 안내) · 마을/포탈/방문지는 마커 더블클릭(450ms)으로 즉시 워프 · 미방문 사냥터 더블클릭은 잠금 안내만.
- 빈 곳 클릭: 팝업 닫기 + 드래그 시작. ESC: 팝업 먼저 닫고, 다시 누르면 화면 닫기. 토스트는 4초 뒤 사라짐(하단 중앙).

## QA · 미리보기

- `rrpg_continent_qa/run_qa.py` — 정적(esprima·redecl/scope·fatal lint·지도 PNG 크기·mcmeta) + QuickJS 단일 섬 데이터 · 다리 · 포탈 서버 · 지도 UI **171검사**, 미리보기 `downloads/RRPG_인벤_고퀄지도_미리보기.png` (menu7_qa/preview.py 렌더러 · pack 텍스처 사용 · hunt5 팝업 열림 상태).
- `downloads/RRPG_시작섬_v5_미리보기.png` — 실제 지형 샘플링 지도 위에 5구역·11 POI 라벨을 얹은 탑뷰(`/workspace/rrpg_map_art/gen_map.py`).
- `rrpg_navping_qa/run_qa.py` — `starter:hunt2`(벚꽃 해안) 기준 3D 핑 HUD 78검사.
