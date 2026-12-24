# 🗺️ RRPG 시작의 섬 — 방문 기록 · 워프 · 인벤 통합 고퀄 지도 UI

2026-12-20 v6 자연형 개편: 시작의 섬은 **자연형 4구역(보스 없음) 단일 섬(반경 ~580)** 입니다.
거리 원호(`zone1R~5R`)와 보스 투기장을 없애고, 시드 보로노이 + 도메인 워핑 구역 · 구불구불한 해안선 · 내륙 호수·강줄기 · 구불구불한 도로망을 적용했으며,
지도는 인벤토리 통합 UI 틀(512×302 + 왼쪽 7탭 독) 안에서 실제 섬 지형을 1:1 로 구운 `starter_map.png` 로 보여 줍니다.
(기존 파일 이름 `RRPG_Continent_Server_v1.js` · `RRPG_Map_Client_v1.js` · `CH.STATE = rrpg:map_state` · `CH.ACT = rrpg:map_act` · `SRV.openMap` 은 호환을 위해 그대로 유지합니다.)

## 파일

| 파일 | 역할 |
|---|---|
| `startup_scripts/RRPG_World_Shared_v1.js` | 단일 섬 `STARTER` · **POI 10개** · `ZONES`(0~4) · `MAP`(1024px · 월드 [-640,640] · 0.8px/블록 · 뷰 512×302) · `worldToTex`/`texToWorld`/`projectWorld` · `parseVisited`/`visitedCsv` · `inSafeZone` · `starterZoneOf`/`starterBiomeAt`/`starterRoadDistance`/`starterStreamDistance`/`starterGorgeDistance` |
| `server_scripts/RRPG_Continent_Server_v1.js` | 단일 섬 다리 — `srv.isIslandBuilt` · `srv.ensureIsland` · `srv.buildIsland` · `srv.isInSafeZone` · `srv.rescueTarget` · `srv.islandHeightAt` (다른 섬은 항상 false) |
| `server_scripts/RRPG_Portal_Server_v1.js` | 상태 패킷 · 방문 기록(20틱 · 반경 14) · 워프(마을/포탈/방문지) · 길 안내 시작·도착·중지 · 모험가 포탈 우클릭 귀환 · `/대륙지도`·`/RRPG지도`·`/rrpg지도` · `/RRPG포탈 초기화` |
| `client_scripts/RRPG_Map_Client_v1.js` | 인벤 통합 지도 UI (`W.cli.open/close/state` · `W.cli.ping` 은 NavPing) |
| `client_scripts/RRPG_NavPing_Client_v1.js` | 3D 위치 핑 HUD — `W.cli.state().nav {on,poi,x,z,name}` · `dim` 을 그대로 읽음 |
| `assets/kubejs/textures/gui/rrpg_map/` | `starter_map.png`(1024×1024 · `.mcmeta` blur) · `marker_{village,hunt,portal,player,flag}.png`(16×16, 보스 마커 없음) — `/workspace/rrpg_map_art/gen_map.py` 로 공용 지형 함수를 직접 샘플링해 생성 |
| `assets/kubejs/textures/gui/life_parchment/` | 메뉴·생활 화면과 같은 다크 베이지 & 세이지 올리브 프레임(`frame.png` · `widgets.png` · `icons.png`) |

## 섬 · POI (총 10개 · 보스 없음)

**v9(2026-12-23): 외해 안전구역 섬 「모험가 마을」 `(-1000,540)` (자연형 비대칭 섬 · 반경 36.1~55.3 · 본섬과 최소 약 490블록)이 스타트**이며, 시작의 섬 남서 끝 옛 광장 자리 `(-382,330)` 은 **모험 대륙 관문**(도착 마당 + 귀환 포탈)입니다.
마을 동쪽 출발 포탈 → 관문 → 동북쪽 메인 도로로 나가면 1구역(Lv.1~4) → 2 → 3 → 4구역으로 이어집니다.

| id | 이름 | 좌표 | 구역 | 권장 레벨 |
|---|---|---|---|---|
| `starter:village` | 모험가 마을 | (-1000, 540) | 안전지대 (0) | 지도 인셋(86,944) |
| `starter:portal` | 모험 대륙 관문 | (-382, 330) | 1구역 | — |
| `starter:hunt1` | 해안 초원 | (-316, 270) | 1구역 | Lv.1~4 |
| `starter:hunt2` | 벚꽃 해안 | (-344, 304) | 1구역 | Lv.1~4 |
| `starter:hunt3` | 자작나무 숲길 | (-112, 168) | 2구역 | Lv.5~9 |
| `starter:hunt4` | 참나무 숲과 바위 지대 | (-8, 300) | 2구역 | Lv.5~9 |
| `starter:hunt5` | 어두운 이끼 숲 | (-205, -190) | 3구역 | Lv.10~14 |
| `starter:hunt6` | 호박 늪지대 | (-82, -308) | 3구역 | Lv.10~14 |
| `starter:hunt7` | 잿빛 바위 고원 | (292, -168) | 4구역 | Lv.15~20 |
| `starter:hunt8` | 고대 폐허 | (322, 108) | 4구역 | Lv.15~20 |

- 구역: 안전지대 = 별도 안전구역 섬(모험가 마을) 전체, 1~4구역은 시드 가중 보로노이 + 도메인 워핑(거리 원호 없음). 구역별 바닥은 한 가지 대표 블록으로 통일(1 grass_block · 2 moss_block · 3 sculk · 4 tuff).
- `CONTINENTS` 는 `all`(시작의 섬 1) + `starter` 두 항목뿐입니다.
- POI 필드: `id·type·name·desc·zone(0~4)·zoneName·lvMin·lvMax·lvText·x·z·dx·dz·mx·my` — `mx,my` 는 1024 텍스처 픽셀 = `(월드 + 640) × 0.8`.

## 방문 기록 · 워프

- **단일 섬** — 'starter' 는 항상 열려 있습니다(옛 `rrpg_unlocked_islands` CSV 는 호환용 `unlocked` 필드로만 전송).
- **방문 기록** `rrpg_visited_pois` (CSV): RRPG 차원에서 20틱마다 확인, 플레이어가 POI 반경 14블록 안이면 기록하고 상태를 다시 보냅니다.
- **워프 가능 조건**: 모험가 마을(`village` → 중앙 광장 스폰) · 모험 대륙 관문(`portal` → 관문 마당) — 언제든. 사냥터 — **한 번 가 본(방문 기록이 있는) 곳만**. 미방문이면 서버가 거부: `한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.`
- **워프 처리** (`rrpg:map_act {act:'warp', poi}`): `execute in kubejs:rrpg run tp <player> <x+0.5> <y> <z+0.5> 0 0`
  - 마을 y=65(TOP_Y+1) · 모험 대륙 관문/사냥터 `starterHeightAt(x,z)+1`. (보스 워프 없음)
  - 생활 월드에서 워프하면 `rrpg_return_pos` 에 복귀 좌표 저장(이후 `/생활월드` 로 복귀).
- **세 포탈** (`chiseled_stone_bricks` 우클릭 · 반경 5.5): ① 마을 동쪽(+28,0) 출발 포탈 → 모험 대륙 관문(-382,330) 이동 ② 모험 대륙 관문 아치 → 마을 중앙 광장 스폰 귀환 ③ 마을 서쪽(-28,0) 생활 월드 귀환 포탈 → 생활 월드(떠나기 전 위치) 복귀.
- **/RRPG포탈 초기화** (OP · 권한 2): 방문 기록·길 안내를 비웁니다.

## 길 안내

- `rrpg:map_act {act:'nav', poi}` → `rrpg_nav_target` 에 `poi|x|z|name` 저장, `🧭 [이름] 길 안내를 시작했어요. 화면의 위치 핑을 따라가세요.`
- 20틱마다 목표까지 수평 거리 ≤ 6(`NAV_DONE_R`)이면 자동 완료: `🧭 [이름] 도착!` 액션바 + 메시지 + 완료음 + 저장 해제.
- `{act:'nav_stop'}` → 중지. 다른 차원으로 나가면 메시지 없이 자동 해제 + 상태 전송.
- 방향·거리·화면 밖 화살표는 클라 HUD `RRPG_NavPing_Client_v1.js` 가 `W.cli.state().nav` 로 그립니다.

## 통신 프로토콜

| 채널 | 방향 | 필드 |
|---|---|---|
| `rrpg:map_state` | 서버 → 클라 | `ver` · `open`(1이면 지도 열기) · `msg` · `msgOk` · `dim` · `unlocked` · `built` · `visited`(CSV) · `zone`(0~4) · `px,py,pz,yaw` · `cur` · `nav`(poi id 또는 '') · `navX,navZ,navName` |
| `rrpg:map_act` | 클라 → 서버 | `act`: `open` · `refresh` · `warp` · `nav` · `nav_stop` + `poi` |

- 지도 UI 는 열려 있는 동안 2.5초마다 `refresh` 를 보내 방문 기록·위치를 갱신합니다.
- `global.RRPGWorld.srv.openMap(player)` · 명령어 `/대륙지도`(이하 별칭) · 메뉴·생활·상점·파티·우편·랭킹·거래·프로필·보이스 화면의 지도 버튼이 모두 `/대륙지도` 또는 `srv.openMap` 으로 이 지도를 엽니다.

## 지도 UI (`RRPG_Map_Client_v1.js`)

### 틀 — 인벤토리 통합 512×302 + 왼쪽 7탭 독
- 설계 좌표 **560×302** = 왼쪽 독 48 + 창 512×302 (`life_parchment/frame.png` 9-슬라이스 + 그림자). 화면이 작으면 균일 축소(k≥0.45, 640×360 → k=1 · 480×270 → k≈0.836) 후 가운데 정렬.
- 독: `MenuCore.dockTabRects(302)` 자리 — 위 6탭(캐릭터·능력치·생활·상점·파티·도감) y=14+i×30, 아래 고정 **메뉴 탭 활성**(y=260 · 4px 돌출 · `tab_on`). 다른 탭 클릭 → `MenuCore.cli.openTab(id)`(없으면 닫기). 활성 메뉴 탭은 무동작.
- 머리띠: 지도 아이콘(`icons.png`) + **시작의 섬** + `모험 지도 · 4구역 · 10개 장소` + ✕ 닫기(`close0/close1`).
- 뷰포트 `492×222` (창 기준 10,42) · 하단 범례 띠 `492×30`(마을·사냥터·포탈·보스·내 위치·길 안내·구역 테두리 + 조작 힌트) · 뷰포트 위쪽 **구역 안내 띠**(높이 26: 1~4구역 색 칩 + 현재 구역 이름·권장 레벨 + 오른쪽 `- 100% +` 배율 칩 — 칩 호버로도 구역 하이라이트, `%` 클릭 = 리셋).
- 팝업: 마커 클릭 → 이름 · 적정 레벨 · 상태 · 버튼 `취소 · 정보 · 길 안내 · 이동`. 미방문 사냥터 [이동] 은 잠금 안내.

### 고퀄 1:1 지도 텍스처
- `starter_map.png` 1024×1024 — 월드 `[-640,640]` (1.25블록/px) 을 공용 지형 함수로 직접 샘플링:
  - 바다: 깊은 파랑 → 얇은 청록 얕은 바다(수심 거리 밴드) → 해안 포말 1px · 잔물결 반짝임.
  - 육지: **구역마다 한 가지 대표 바닥색으로 균일**(1구역 연두 초원 · 2구역 선명한 숲 초록 · 3구역 짙은 이끼 청록 · 4구역 잿빛 바위 고원) — 이질 색 패치·얼룩·구역 경계 점선은 그리지 않습니다. 그 위에 높이 음영(북서 광원)·고도 밝기만 미세하게.
  - 해안: 모래·젖은 모래·절벽 암반. 물: 연못 4곳·강줄기(깊이·물결·수련잎). 도로: 흙길+자갈·조약돌 가장자리·디딤돌(폭 4~5블록). 나무 다리 2곳(연못1·개울).
  - 캐노피: 1구역 연한 초록 나무 + 벚꽃 해안/광장 주변만 분홍 벚꽃, 2구역 초록 계열(자작나무 길은 밝은 초록), 3구역 짙은 청록 침엽·어두운 참나무, 4구역 드문 회녹색 고목·회색 바위. 구조물: 광장 고리·분수·상점 터·랜턴 기둥·벚꽃나무·캠프, 관문 3곳, 보초탑, 고대 폐허 제단 2곳, 잭오랜턴, 호박밭.
- 표시: `g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, 1024, 1024)` 로 보이는 영역만 잘라 그림. 텍스처 밖 좌우 여백은 가장자리 바다 1px 열을 늘려 이어 붙여(seamless) 바다가 끊기지 않습니다. 텍스처가 없으면 단색 바다 + 초록 원 폴백.
- 줌: **연속 배율 0.6x ~ 4.0x**(기본 1.0x = 섬 전체 · `viewScale = zoom × 222/1024`). 휠 한 칸 ×1.26 · `=`/`-` 키 ×1.45 · 상단 `- % +` 칩 — 모두 **커서 기준 앵커**(커서 아래 텍스처 지점을 고정한 채 지수 감쇠 약 70ms 시정수로 부드럽게 이동) · 드래그 이동(진행 중 앵커는 놓음) · 빈 곳 더블클릭 / `R` / `0` = 1.0x 중앙으로 부드럽게 리셋 · 마커 더블클릭은 기존대로 바로 이동. 카메라는 텍스처 밖으로 나가지 않게 클램프(가로는 1.26x 이하에서 전체 폭이 보여 중앙 고정).
- 구역 호버 — **경계 폴리곤 하이라이트 + 툴팁**: `ZONE_RINGS`(0 안전구역 섬 · 1 초원 · 2 숲 · 3 어두운 숲 · 4 늪지)는 `RRPG_World_Shared_v1` 의 `starterShapeRadius`·`starterZoneOf`·`inSafeIsland` 를 격자 샘플링(마칭 스퀘어즈 → Chaikin ×2 → Douglas-Peucker)해 만든 실제 구역 경계 그대로다(꼭짓점 32/125/201/249/303 · 면적 초원 74,332 · 숲 171,491블록² ≈ v10 실측). 커서가 구역 위(또는 그 구역 마커·이름 라벨·상단 구역 칩)에 올라가면 그 구역만 ① 밝힌 구역 색 0x3A 반투명 채움(스캔라인 2px) ② 6px 은빛 글로우(맥동) ③ 4px 어두운 대비선 ④ 2px 은백 코어 ⑤ 1px 흰 심 외곽선으로 밝아지고, 짙은 남회색(`0xF41E2836`) + 은빛 테두리 툴팁 카드에 아이콘 틀 + `구역 이름` · `적정 레벨 Lv X~Y` 를 띄운다(사냥터 마커는 아이콘·이름·레벨, 안전구역 마을은 인셋의 0구역 경계). 커서 아래 구역 판정은 `starterZoneOf` 를 그대로 호출한다. 팝업이 열려 있으면 툴팁은 숨기고 하이라이트만 유지.
- 마커: 마을·포탈·사냥터 · 내 위치 핀 · 길 안내 목표 깃발. 기본 배율(≤1.02x)에서는 마을·포탈·보스 라벨만, 확대하면 모든 장소 라벨이 겹침 회피로 표시됩니다(라벨 위 호버도 그 장소 호버).
- 미리보기 산출물: `/workspace/downloads/RRPG_지도_확대축소_지역테두리_미리보기.png`(전체 100% / 확대 210% / 호버 경계 테두리+툴팁 3컷) · `/workspace/downloads/RRPG_인벤_고퀄지도_미리보기.png` · `/workspace/downloads/RRPG_시작섬_v5_미리보기.png`(탑뷰).

## QA

- `rrpg_mapzoom_qa/run_qa.py` — 101개 + 미리보기 렌더: 지도 확대·축소(부드러운 연속 배율·커서 앵커·0.6x~4.0x·키/칩/더블클릭 리셋·드래그) · 구역 호버(경계 폴리곤 충실도·면적·판정·반투명 채움·은빛 외곽선 4겹·툴팁·마커/라벨/칩 호버) · 기존 팝업/길 안내/이동 회귀.
- `rrpg_continent_qa/run_qa.py` — 171개: 단일 섬·POI 10개·4구역·자연형 해안/협곡·도로 연결(8 사냥터·관문 3·광장)·다리 2곳·포탈 워프/방문 기록/길 안내·인벤 지도 UI 드로우 op + 미리보기 렌더.
- `rrpg_navping_qa/run_qa.py` — 78개: 3D 핑 투영/클램프/HUD.
