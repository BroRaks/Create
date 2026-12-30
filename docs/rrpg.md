# ⚔️ RRPG 차원 — 안전구역 섬(모험가 마을) + 시작의 섬 (`/rrpg`)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 공허 차원 `kubejs:rrpg` 에 자동 생성되는 **외해 안전구역 섬(v14 · 모험가 마을 · 자연형 비대칭 섬)** 과 **계단식 4단계 고도 시작의 섬(v14 · 시작 지점 `(-497,68,269)` · 도로 16노선 재배치 · 사냥터 포켓 24곳 고른 분산 · 도로 위 건축물 0 · 표지판 0기)** 입니다.

> 🆕 **2026-12-28 v15 통합 월드 지도 비대칭 실제 좌표 + map v15 — 2·3섬 실제 월드 중심 이동 · PNG 3종 투명 컷아웃 · 곡선 뱃길** (표식 키 2섬 `rrpg_built_i2_v2` · 3섬 `rrpg_built_i3_v2`, 이전 `rrpg_built_i2_v1`·`rrpg_built_i3_v1` 은 LEGACY · 1섬 `rrpg_built_v14` 유지)
> - **실제 월드 좌표 비대칭 배치**(디스플레이 오프셋 없음 · 지도 = 실제 월드 1:1): 모험가 마을 `(-1000, 540)` · 시작의 섬 `(0, 0)` 고정, **잿빛 왕관 `(3000, -650)`(북동)** · **침몰한 산호 도시 `(2300, 1800)`(남동)** 로 실제 OX/OZ 이동. 육지-육지 최단거리 실측: 1↔2 **1,528블록** · 1↔3 **1,841블록** · 2↔3 **1,430블록** · 마을↔2 **3,124블록** · 마을↔3 **2,722블록** (모두 ≥1,200 · 마을↔1 ≈490 유지).
> - **좌표 1:1 동기화**: `RRPG_Island2_Shared_v1.js`/`RRPG_Island3_Shared_v1.js` OX/OZ · POI 57곳 · `ZONE_RINGS` 5~12 · 뱃길 3개 · 부두 아치·포탈 핸들러(`RRPG_Island2_Server_v1.js`/`RRPG_Island3_Server_v1.js`) · `RRPG_Map_Client_v1.js` `worldMaps()` 사각형(1섬 `[-640,640]²` · 2섬 `1950..4010 × -1760..300` · 3섬 `1380..3220 × 895..2735`) 전부 새 실제 좌표 기준.
> - **PNG 3종**: `starter_map.png` · `island2_map.png` · `island3_map.png` 바다 배경 알파 0 컷아웃(해안 4.5px 얕은 물 페더링) · 구워진 섬/구역/장소 글자·범례 0(동적 라벨만) · 1섬 SW 모험가 마을 미니 인셋도 투명 배경의 깨끗한 실루엣으로 분리.
> - **지도 UI**: 맑은 해역 그라데이션 + 미세 해도 격자·등심선·나침반 · 뱃길 3개 cubic 베지어 곡선 점선 · 포커스 칩 카메라(1섬 1.0× · 2섬 0.62× · 3섬 0.70×). 미리보기 `downloads/RRPG_통합지도_v15_RPG배치_미리보기.png`.

> 🆕 **2026-12-28 v14 시작의 섬 — 시작 지점 `(-497,68,269)` · 도로 16노선 재배치 · 도로 위 건축물 0** (표식 키 `rrpg_built_v14`)
> - **시작 지점 `(-497, 68, 269)`** (1구역 초원 서쪽 해안 곶 · 메인 간선 `main` 출발점): 지면 67 평탄(발 68 — 반경 9 평탄, 22까지 자연 블렌드) · 10×11 도착 마당(`stone_bricks` 가운데 줄 + `polished_andesite` 양옆) · 아치 관문 반폭 **동적**(`rrpgAdventureGateSpan` = 7 → 기둥 `(-497,262)`·`(-497,276)` 이 도로 가장자리 밖 1.85칸). 안전구역 마을 출발 포탈(`-972,540` → `RRPG_SAFE_ISLAND.gate`)·POI `starter:portal`·지도 좌표 전부 이 자리로 이동.
> - **도로 16노선 재배치**(약 4,966블록 · 폭 9~10칸): `main`(1,932) · `forestSwamp`(435) · `meadowNorth`(196) · `meadowSouth`(107) · `lakeDock`(55) · `forestNorth`(214) · `forestEast`(277) · `forestSouth`(231) · `darkWest`(439) · `darkNorth`(300) · `altar`(86) · `darkRuin`(71) · `swampNorth`(195) · `swampNE`(345) · `swampSouth`(163) · `swampRuin`(55). 중심 반경 200 안 도로 비율 **33.0% → 18.8%**(r150 19.4% → 8.5%), 관문 4곳 분산(① 초원 고개 `(-247,441)` · ② 거목 협곡 아치교 `(-115,45)` · ③ 바위 협곡 관문 `(25,-207)` · ④ 남동 협곡 다리 `(74,167)`), 해안 이격 확대(해안 25칸 미만 구간 180 → 114점, 모두 3곳 좁은 목 — `darkNorth` 북쪽 반도 목 min 15 · `darkWest` 서쪽 곶 목 min 22 · `main` 초원 고개 접근 min 22).
> - **도로 위 건축물 0**: 크기 있는 구조물은 공용 가드 `rrpgRoadClearFor(x,z,half)`(도로 가장자리에서 구조물 반경+1칸 이상 여유)를 통과할 때만 짓는다 — 초원 정자·풍차 · 숲 보초탑·호수 선착장 · 어두운 숲 이끼 제단·유적 · 늪지 폐허 탑 2곳과 잔해 바위·부러진 기둥 · 보스 텔포진 · 동쪽 부두 석주 · 낙목. 랜드마크 예약 반경은 구조물+거목 수관(7)을 덮게 넓혀(정자 10 · 풍차 13 · 보초탑 10 · 제단 11 · 유적 13 · 폐허 탑 11) 나뭇잎이 구조물을 덮지 않는다. 관문 아치 기둥은 `rrpgGateSpan` / `rrpgAdventureGateSpan` 이 도로 밖에 세운다. 협곡 다리 끝 절개지(림이 상판보다 높은 칸)는 `rrpgTaskGorgeBridges` 가 상판 위 흙·암반을 덮어내고, 개울 나무다리는 `rrpgBuildRoadBridges` 가 둑이 낮은 칸까지 상판으로 덮는다.
> - **사냥터 포켓 24곳 고른 분산**(초원 4 · 숲 6 · 어두운 숲 6 · 늪지 8): 구역 안쪽에 고르게 — 구역 내 최소 간격 100 / 131 / 153 / 146칸(v13 52 / 63 / 40 / 63) · 구역 간 최소 77칸 · 해안거리 최소 38칸(v13 27) · 구역 중심에서 평균 89 / 164 / 185 / 191칸. 이름은 `starter:hunt1`~`hunt24`(초원 들꽃 초원 마당·고개 앞마당·바람 언덕 마당·남쪽 초원 마당 …).
> - **지도 v14 — 통합 월드 지도**: `RRPG_Map_Client_v1.js` 가 섬별 텍스처를 "월드 좌표 그대로" 한 좌표계에 그린다(1섬 `[-640,640]²` · 2섬 `1950..4010 × -1760..300` · 3섬 `1380..3220 × 895..2735` · 모험가 마을 `(-1000,540)`). 머리띠의 `⇄` 필터 전환을 없애고 **[전체] [1섬] [2섬] [3섬] 포커스 칩**으로 카메라를 그 섬으로 옮긴다. 축소하면 3개 섬이 한 화면에 실제 거리 비율로 보이고, 확대하면 해당 섬 텍스처가 선명하다. 줌 하한 = 통합 맞춤(`zoomMin()` ≈ 0.36× · 기준 1.0× = 1섬이 뷰포트 높이).
> - **사냥터 마커 LOD**: 통합 뷰(zoom ≤ 0.52) 사냥터 0개(섬 이름·구역 이름·마을/관문/부두/보스만) → 중간(≤ 1.15) 구역당 대표 사냥터 2곳만 작은 아이콘(11px) → 가까이 화면 안 사냥터 전부(라벨은 아주 확대 1.9×↑ 또는 호버·길안내). 구역 이름·섬 이름 동적 라벨, 뱃길 점선(1섬 고대 폐허 부두 ↔ 2섬 모래 관문 · 2섬 잿불 부두 ↔ 3섬 산호 부두 · 마을 출발 포탈 ↔ 1섬 시작 지점).
> - **표식 키 `rrpg_built_v14`** (legacy `rrpg_built_v13` → 전체 재생성) · `starter_map.png`(1024²) 재생성 · 미리보기 `downloads/RRPG_시작섬_v14_미리보기.png` · 비교 `downloads/RRPG_시작섬_도로수정_비교.png` · 통합 지도 `downloads/RRPG_통합지도_축소뷰_미리보기.png`.

> 📜 **2026-12-28 v13 시작의 섬 (v14 이전) — 계단식 4단계 고도 · 도로 16노선 · 사냥터 포켓 24곳 · 표지판 0기** (표식 키 `rrpg_built_v13`)
> - **실루엣·지형 격자**: 확정 시안(`island_v13_work/v13_data.json` · `v13_field.npz`)을 500×500 격자(2.56블록/셀)로 담은 `V13DATA`(zone · hgt · feat · coast 4종 base64)를 `RRPG_World_Shared_v1.js` 가 쌍선형 보간해 씁니다. 단일 본섬(만 3 · 곶 10+ · 반도 4 · 좁은 목 1) · 주변 작은 섬 0.
> - **계단식 고도**: 1구역 초원 67.0 → 2구역 숲 74.5 → 3구역 어두운 숲 82.5 → 4구역 늪지 4단(76.5 → 71.8 → 68.0 → 65.8 · 보스 저지 65.8). 절벽 암반(경사 >0.95) · 늪지 4단 계단 림은 `deepslate_tiles`/`polished_deepslate` 연석.
> - **경계**: ① 초원 고개(사면 램프) · ② 거목 협곡 석조 아치교 · ③ 바위 협곡(석조 아치교) 관문 · ④ 남동 협곡 목재 다리 — 협곡 3개가 섬 중앙에서 만나는 Y자 협곡계(`feat` 1~7). 협곡 다리 3곳은 `rrpgTaskGorgeBridges`, 개울 나무다리 1곳은 `rrpgBuildRoadBridges`.
> - **도로 16노선**(약 4,436블록 · 폭 9~10칸): 핵심 R1~R7(`main · forestSwamp · lakeDock · windmill · altar · darkRuin · swampRuin`) + 깊은 지선 R8~R16(`cherryCoast · westCape · forestSouth · forestEast · darkWest · darkNorth · swampNorth · swampNE · swampSouth`). 노면 1~3구역 `stone_bricks`+연석 `polished_andesite` · 4구역 `deepslate_tiles`+연석 `polished_deepslate` · 늪지 계단 림 램프 7곳. 도로는 협곡 사면 램프에서도 바위보다 먼저(포장 유지).
> - **사냥터 포켓 24곳**: 초원 4 · 숲 6 · 어두운 숲 6 · 늪지 8 (지름 26~36 · 평탄 원형 전투 마당 · 도로 가장자리에 바로 닿는 입구 · 내부 식생/장애물/물 0 · 반경+3 식생 제외). POI `starter:hunt1`~`hunt24`.
> - **표지판 0기**: 안전구역 마을 5 · 모험 대륙 관문 1 · 구역 관문 3 전부 제거(`rrpgTaskVillageSigns` · `rrpgGateSignPos` · `rrpgPlaceSign` 삭제). `rrpgGateSpan` 은 교량 관문 기둥이 상판 밖(반경 여유 0.9+)에 서도록 확장.
> - **랜드마크**: 초원 정자·중세 풍차(기단 5×5·목조 탑신·원추 지붕·네 날개) · 숲 보초탑(7×7 기단·총안 여장·화살창)과 거울호수 선착장 · 어두운 숲 이끼 제단(3단 계단)·고대 석조 유적(무너진 회랑) · 늪지 고대 폐허 탑 2곳·덩굴 버드나무 3그루·거대 버섯 · 보스 텔포진 `(500,38)` · **동쪽 고대 폐허 부두** `(546,104)` → 잔교 `(556,104)`(POI `starter:eastdock` · 2단계 잿빛 왕관 뱃길 자리).
> - **구역 내부 디자인**: 구역별 은은한 바닥 색 변주(초원 잔디+이끼+거친 흙 · 숲 이끼+뿌리흙 · 어두운 숲 회백토+거친 흙+뿌리흙 · 늪지 4단 균사체+진흙/영혼흙/회백토) · 들꽃 군락 · 벚꽃 해안(분홍 꽃잎) · 호박밭/잭오랜턴 · 이끼 바위·낙목·진달래.
> - **유지 규칙**: 2구역 숲 곰 2.0배·멧돼지 1.5배(`rrpg_zone_spawn`) · 숲 잎 +5칸 lush · 나무 간격 ≥7.0칸 · 도로 위 나뭇잎/원목 0 · `BOMD`·`Hybrid Aquatic`·`Cataclysm`·`Naturalist` 격리 코드 무변경.
> - **표식 키 `rrpg_built_v13`**: v12 이하 서버는 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 자동으로 다시 만들고, `/RRPG재생성`(force)도 전체 재생성.
> - **지도**: `starter_map.png`(1024²) · `ZONE_RINGS` · `marker_dock.png` 부두 마커를 v13 기준으로 재생성. 지도 미리보기 `downloads/RRPG_시작섬_v13_미리보기.png`.

> 🆕 **2026-12-28 v14 2번째 섬 「잿빛 왕관」 — 자연 실루엣 · 5~8구역(Lv.21~40) · 도로 13노선 · 사냥터 포켓 11곳 · 표지판 0기** (표식 키 `rrpg_built_i2_v1` · 시작의 섬 `rrpg_built_v14` 와 완전 분리)
> - **배치**: `kubejs:rrpg` world 중심 `(3000, -650)` · 자연 실루엣 `worldmap_v2_natural_work/island2_nat.py` 이식 · 육지 1덩어리(부속 섬 0) · 월드 육지 bbox x `2009..3945` · z `-1355..-105` · 시작의 섬 육지 끝(x≈554)과 간격 **1,528블록(≥1,200)**.
> - **데이터**: 새 startup `RRPG_Island2_Shared_v1.js` (`global.RRPGIsland2` · 640×430 격자 셀 3.22블록 · zone/hgt/coast base64 · 640KB) — `RRPG_World_Shared_v1.js` 가 `ZONES` 5~8 · `ISLANDS` 2번째 섬 · `POIS` 15곳(총 43) · `islandAt`/`starterZoneOf`/`starterHeightAt`/`islandHeightAt`/`insideIsland2`/`mapOf`/`inSafeZone(모래 관문)` 에 합칩니다.
> - **생성기**: 새 독립 분할 생성기 `RRPG_Island2_Server_v1.js` (완료 표식 `rrpg_built_i2_v1`) — 모래 관문·관문 3·사구 신전·오아시스·서리 감옥 폐허·잿불 제단·잿불 대장간 폐허 부두·심연 성채·옥좌·빛의 다리·부유 제단·도로 랜턴·포켓 테두리 13개 작업 + 산개 937 + 식물 1,550. `/RRPG2재생성`(OP)으로 강제 재생성.
> - **도로 13노선(약 4,183블록 · 폭 9.2~9.6칸 · 경사 ≤0.16 · 끊김 0)**: 메인 `잿빛 왕관 대로`(2,454블록 · 모래 관문 → 관문 ① → ② → ③ → 심연 성채 입구) + 사냥터 지선 8 + 사구 신전 길 + 서리 감옥 옛길 + 잿불 제단·용암 협곡 길 + 잿불 부두 길.
> - **표지판 0기 · 삼두 드래곤 표기/배치 0건** · 새 모드 0개(기존 Biomes O' Plenty · Cataclysm · 바닐라 블록만) · `BOMD`·`Hybrid Aquatic`·`Cataclysm`·`Naturalist` 격리 코드 무변경.
> - **부두 상호 텔레포트**: 시작의 섬 고대 폐허 부두 아치 `(543, 71, 104)` ↔ 잿빛 왕관 모래 관문 아치 `(2094, 77, -481)` (우클릭 `chiseled_stone_bricks`, 표지판 없음). 3단계 산호 도시 연결용 잿불 대장간 폐허 부두는 local `(569, 461)` = world `(3569, -189)` · 잔교 끝 local `(569, 514)` = world `(3569, -136)`.
> - **지도**: `island2_map.png`(1024² · local x `-1050..1010`, z `-1110..950` = world `1950..4010`, `-1760..300`) · `ZONE_RINGS` 5~8 · 지도 UI 머리띠 `⇄ 시작의 섬 / ⇄ 잿빛 왕관` 전환·현재 섬 자동 추적·마커/플레이어 핀 섬별 분리. 미리보기 `downloads/RRPG_잿빛왕관_미리보기.png`.
> - 상세 설계·좌표·QA 는 문서 맨 아래 「2번째 섬 「잿빛 왕관」」 절 참고.

> 🆕 **2026-12-28 v15 3번째 섬 「침몰한 산호 도시」 — 자연 실루엣 · 9~12구역(Lv.41~60) · 도로 8노선 · 전투 마당 11곳(사냥터 8+정예 3) · 표지판 0기** (표식 키 `rrpg_built_i3_v1` · 잿빛 왕관 완성 후 자동 시작)
> - **배치**: `kubejs:rrpg` world 중심 `(2300, 1800)` · 자연 실루엣 `worldmap_v2_natural_work/island3_nat.py` 이식 · 육지 1덩어리(부속 섬 0) · 월드 육지 bbox x `1473..3129` · z `1325..2303` · 잿빛 왕관 육지 끝(z≈624)과 간격 **1,430블록(≥1,200)**.
> - **데이터**: 새 startup `RRPG_Island3_Shared_v1.js` (`global.RRPGIsland3` · 660×410 격자 셀 2.66블록 · zone/hgt(40+0.25칸)/coast base64 · 747KB · hgt 기준 40) — `RRPG_World_Shared_v1.js` 가 `ZONES` 9~12 · `ISLANDS` 3번째 섬 · `POIS` 14곳(총 57) · `islandAt`/`starterZoneOf`/`starterHeightAt`/`islandHeightAt`/`insideIsland3`/`mapOf`/`inSafeZone(산호 부두)` 에 합칩니다.
> - **생성기**: 새 독립 분할 생성기 `RRPG_Island3_Server_v1.js` (완료 표식 `rrpg_built_i3_v1`) — 유리 아치·관문 3·산호 부두·산호초 석호·대성소·원형 아레나·정예 마당 3·진주 궁전 폐허 회랑·유리 돔·기포 샘·해구 다리 3·도로 랜턴·마당 테두리 13개 작업 + 산개 1,071 + 식물 1,500. `/RRPG3재생성`(OP)으로 강제 재생성. 잿빛 왕관(`rrpg_built_i2_v1`) 완성 후 자동 시작.
> - **도로 8노선(약 2,573블록 · 폭 9.2~9.6칸 · 경사 ≤0.16 · 끊김 0)**: 메인 `침몰 대로`(1,959블록 · 산호 부두 → 관문 ① → ② → ③ → 대성소 입구) + 대성소→아레나 길(95) + 지선 6. 해구 협곡 위 3구간은 다리(`해구 관문교` · `수정 다리` · `등불 다리`).
> - **표지판 0기** · 새 모드 0개(기존 Biomes O' Plenty · Cataclysm · 바닐라 블록만) · `BOMD`·`Hybrid Aquatic`·`Cataclysm`·`Naturalist` 격리 코드·`RRPG_MobSpawner_Server_v1.js` 무변경.
> - **부두 상호 텔레포트**: 잿빛 왕관 「잿불 대장간 폐허 부두」 아치 `(3569, 88, -181)` (`cataclysm:chiseled_obsidian_bricks`) ↔ 침몰한 산호 도시 「산호 부두」 아치 `(1524, 84, 1917)` (`minecraft:chiseled_stone_bricks`) — 우클릭 상호 텔레포트(표지판 없음).
> - **지도**: `island3_map.png`(1024² · local x `-920..920`, z `-905..935`) · `ZONE_RINGS` 9~12 · 지도 UI 머리띠 `⇄ 시작의 섬 → ⇄ 잿빛 왕관 → ⇄ 침몰한 산호 도시` 3섬 순환 · 현재 섬 자동 추적 · 구역 칩 12개(1~12 압축 숫자 칩). 미리보기 `downloads/RRPG_침몰한산호도시_미리보기.png`.
> - 상세 설계·좌표·QA 는 문서 맨 아래 「3번째 섬 「침몰한 산호 도시」」 절 참고.

> 🆕 **2026-12-27 도로·숲 대개편 + 숲 곰 2배 · 멧돼지 1.5배** (표식 키는 `rrpg_built_v10` 그대로 — 기존 섬은 `/RRPG재생성` 또는 새 청크에서만 반영)
> - **도로 폭 +6칸**: 모든 도로의 반폭에 `ROAD_HALF_EXTRA=3` 을 더합니다(main 2.15→5.15 · 일반 1.55~1.85→4.55~4.85 · 전체 9.1~10.3칸). `starterRoadDistance` 가 확장된 반폭 기준이고 `rd.half` 로 노출합니다.
> - **도로 평탄화**: `buildRoadProfiles` 가 길을 따라 자연 지형 표본을 이동평균 2회(±2표본)·표본당 높이 변화 ≤1칸으로 다듬은 프로필을 만들고, `starterTerrainFloat` 이 도로 칸은 그 높이로 평평하게, 가장자리 6칸(`ROAD_BLEND`)은 자연 지형으로 블렌드합니다(물 62/63은 그대로 두어 다리가 건넘).
> - **깔끔한 노면**: 도로 칸은 무작위 혼합 없이 구역별 한 가지 톤 — 1~3구역 중앙 `stone_bricks` + 연석 1.2칸 `polished_andesite`, 4구역 늪지 중앙 `deepslate_tiles` + 연석 `polished_deepslate`. 나무 다리는 상판 높이 = 도로 프로필, 내부 `spruce_planks` · 가장자리 `oak_planks`+울타리, 물 밑까지 `oak_log` 기둥.
> - **도로 여유**: 나무 기둥 중심은 도로 가장자리에서 `RRPG_ROAD_TREE_CLEAR=8.5`칸 밖(잎 최대 반경 7.5 + 1). 풀·꽃·호박은 2.0칸 밖. `rrpgOnRoadCell`(0.25) 로 바위·낙목·기둥 등도 도로를 피합니다. 관문 아치 기둥은 `rrpgGateSpan` 으로 도로 밖(±6~7)으로, 표지판은 `rrpgGateSignPos` 가 도로 밖 자리를 찾아 섭니다.
> - **숲 → 늪 연결로** `forestSwamp`(base 폭 1.85 → 전체 9.7칸): 숲 동쪽 숲길 `(152,158)` → 늪지 남쪽 순환길·메인 도로 교차점 `(322,108)`. 늪지 버드나무 `(280,120)` 남쪽을 돌아가고 물을 건너지 않습니다.
> - **2구역 숲 전용 나무 배치** (`rrpgJobScatterForest`): 지터드 삼각 격자 + 랜덤 채움. 기둥 중심 간격 — 1×1–1×1 8.0 · 1×1–2×2 8.5 · 2×2–2×2 9.0 (기둥 순수 간격 ≥7.0칸). 목표 나무 1,450그루(2×2 거목 300) + 비나무 장식 320(`RRPG_SCATTER_TARGETS[2]=1800`). 고정 랜드마크 나무도 간격 그리드에 올려 산개 나무가 붙지 않습니다.
> - **2구역 숲 수관 lush 프로필** (`rrpgTreeSmallOak/Birch · rrpgBigTree` 의 `lush` 인자): 잎 시작이 표준보다 정확히 +5칸 위 — 소목 잎 h+11(oak)/h+12(birch) · 거목 잎 h+12 · 꼭대기 h+18 / h+19 / h+21~22 · 최대 반경 5 / 5 / 7 · 층수 8~10층. `RRPG_SCATTER_ZONE_MARGIN=7`.
> - **숲 곰 2배 · 멧돼지 1.5배** (`RRPG_MobSpawner_Server_v1.js`): `naturalist:bear` `generic.scale` 2.0(히트박스 1.4×1.7 → 2.8×3.4) · `naturalist:boar` 1.5(0.9×0.9 → 1.35×1.35). 소환 NBT `attributes` 와 0.5초 주기 스캔(`enforceNaturalistScale`) 둘 다로 `rrpg_zone_spawn` 개체만 고정 — 생활 월드 자연 스폰은 그대로.

> 🆕 **2026-12-23 자체 몹 전환** — 몬스터 모드 22종 제거로 초원 포자쟁이 2종과 숲 곰·숲 멧돼지를 바닐라 베이스 + EMF 이름 규칙 모델(`emf/cem/*.properties`) 자체 몹으로 교체. [rrpg-custom-mobs.md](rrpg-custom-mobs.md)


> 🆕 **2026-12-23 v10 개편 — 1구역 초원 ↔ 2구역 숲 경계를 손그림 흰 선으로 확장 + 구역 혼합 방지**
> - 형락님이 지도에 흰 선으로 그은 경계를 `STARTER.meadowEdge`(점 38개 · 북서 해안 만 끝 `(-352,66)` → 남동 해안 바다 `(-173,413)`)로 저장했습니다. 이 선의 왼쪽(남서쪽) 전체가 1구역 초원(`grass_block`)이고, 오른쪽은 기존 2~4구역 보로노이입니다.
> - 구역 판정은 `starterZoneField` 하나가 정합니다: 안전구역 섬 → 0, `meadowEdge` 왼쪽 → 1, 나머지는 2~4구역 가중 보로노이(1구역 시드 5개는 경쟁에서 빠지고 고도 블렌드에만 참여 → v9 지형 높이 유지).
> - 혼합 방지: 산개 장식(나무·바위 등)은 중심+반경 6블록 8방향이 모두 같은 구역일 때만(`starterZoneMarginOk` · `RRPG_SCATTER_ZONE_MARGIN=6`), 풀·꽃·버섯은 반경 2블록이 같은 구역일 때만(`RRPG_PLANT_ZONE_MARGIN=2`) 심습니다. 꽃밭(`rrpgFlowerCluster`)은 반경 1블록 여백, 초원 낙목은 이끼 토퍼를 생략합니다. 지도 텍스처 캐노피도 구역 경계 여백을 지켜 그립니다.
> - 구역을 쓰는 모든 스크립트(`RRPG_Server_v1.js`·`RRPG_MobSpawner_Server_v1.js`·`RRPG_MeadowMushroomSpawn_Server_v1.js`·`RRPG_ZoneBanner_Server_v1.js`·`RRPG_Portal_Server_v1.js`·`RpgLevel_Server_v1.js`)가 같은 `starterZoneOf` 를 씁니다. 몹 스포너 2개는 완료 표식을 공용 `STARTER_BUILT_KEY` 에서 읽도록 고쳤습니다(전에는 `rrpg_built_v7` 하드코딩).
> - 표식 키 **`rrpg_built_v10`**. **v9 이하 서버는 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 자동으로 다시 만듭니다**(fullClear · 대기 발판 대피 · 실게임 약 2~3분). 본섬 지형·나무 경계가 바뀌어 부분 재생성으로는 맞출 수 없기 때문이며, 안전구역 섬은 같은 모양으로 함께 재생성됩니다. `/RRPG재생성`(force)도 전체 재생성.
>
> 🆕 **2026-12-23 v9 개편 — 안전구역 섬을 서남쪽 외해로 멀리 + 자연형 비대칭 섬 모양**
> - 안전구역 섬 「모험가 마을」을 `(-520, 420)`(본섬과 19블록)에서 **서남쪽 외해 `(-1000, 540)`** 으로 옮겼습니다. 본섬 해안과 **최소 약 490블록(30.6청크)** 바다 간격 — 24청크(384블록) 시야에서도 두 섬이 서로 보이지 않습니다.
> - 원형(반경 40±1.8)을 버리고 **자연형 비대칭 섬**(실제 해안 경계 반경 36.1~55.3 · 비율 1.53)으로 개편: 남서(132°)·북북동(-72°)의 완만한 곶, 남남동(72°)·서쪽(-168°)의 작은 자갈/바위 곶, 북서(-138°)·남동(40°)·북동(-28°)의 들어간 만(코브, 넓은 모래사장), 방향 워블+위치 fBm 노이즈, 물가 한 칸 낮은 얕은 모래톱(y=63 · 육지 반경 +2.5블록), 해안 바위 더미 7곳.
> - 모든 시설(스폰 광장 `0,0` · 집 4채 `±16,±16` · 분수대 `0,+25` · 훈련장 `0,-22` · 동서 포탈 `±28,0` · 십자 돌길)은 해안에서 최소 7블록 이상 안쪽 평지 위에 있습니다. 스폰 반경 5블록은 완전 개방 평지(고체 0 · 물 0).
> - 동쪽 `(+28,0)` **모험 대륙 출발 포탈** → 시작의 섬 **모험 대륙 관문 `(-382, 330)`**, 서쪽 `(-28,0)` **생활 월드 귀환 포탈** → 생활 월드.
> - 재생성 범위: 본섬(±640 · 30 forceload 밴드)과 외해 안전구역 섬(`-1000,540 ±70` · 별도 밴드 1개)을 **따로** 비우고 짓습니다(가운데 빈 바다는 안 건드림).
> - 지도 텍스처(`starter_map.png`)에는 본섬을 1:1 로 유지하고, 왼쪽 아래 바다에 **안전구역 섬 미니 인셋**(`inset: cx 86, cy 944`)으로 그렸습니다. 마을 POI `mx,my` = 인셋 중심.
> - 표식 키 **`rrpg_built_v9`**. **v8 서버는 첫 부팅 때 안전구역 섬만 새 위치로 자동 재배치**(safeOnly — 본섬 유지 · 옛 자리 `(-520,420)` 반경 46 원형 비우기 · 옛 허수아비/라벨 엔티티 정리 · 새 자리 y=120 대기 발판 대피). v7 이하 서버는 첫 부팅 때 시작 섬 전체(±640 + 외해 안전구역 섬)를 비우고 새로 만듭니다. `/RRPG재생성`(force)은 본섬+안전구역 섬 전체 재생성.

(2026-12-20 v7: 4구역 통합 · 바닥 4종 초원/숲/어두운 숲/늪지 · 늪지 보스 텔포진 1곳. v6: 동심원 거리 구역을 없애고 시드 보로노이 + 도메인 워핑 4구역.)

> 🗺️ 포탈 · 방문 기록 · 워프 · 인벤 통합 고퀄 지도 UI 는 [rrpg-continent.md](rrpg-continent.md) 참고.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RRPG_World_Shared_v1.js` | **안전구역 섬(모험가 마을) 배치·바닥(`STARTER.safeIsland`, `safeIslandSurfaceId`) + 시작의 섬 모양·높이·구역·바이옴·도로·연못·강줄기·협곡·POI·지도 투영 단일 정의**(`STARTER`, `ZONES`, `MAP`) — 서버 생성기·포탈·허수아비·지도 UI·QA·지도 텍스처 생성기가 함께 씀 |
| `kubejs/server_scripts/RRPG_Server_v1.js` | **분할 생성기(`ServerEvents.tick`)** · 광장/캠프/관문 3곳/다리 2/랜드마크/구역별 산개 장식 · 명령어 · 구역 안내 · 보호 로직 (몹 레벨 코드 없음 — Remnants 담당) |
| `kubejs/server_scripts/RRPG_DeathRespawn_Server_v1.js` | RRPG 차원 사망 시 침대·기본 월드 대신 안전구역 마을 중앙 광장 즉시 부활 (`LivingDeathEvent` · `PlayerRespawnPositionEvent` · `PlayerEvents.respawned` · `loggedIn`) |
| `kubejs/server_scripts/RRPG_DeathKeep_Server_v1.js` | **RRPG 차원 사망 시 인벤토리(메인 36·갑옷 4·보조손·Curios) 보존 + 드롭 0·무덤(gravestone) 0** — `LivingDeathEvent`(LOWEST) 스냅샷 → `LivingDropsEvent`(HIGHEST) 취소 → `PlayerEvents.respawned` 복원. 생활 월드 무덤은 그대로 |
| `kubejs/server_scripts/DimensionInvSplit_Server_v1.js` | **생활 ↔ RRPG 인벤토리 완전 분리** — 차원에 따라 두 독립 프로파일(`life` / `rrpg`)로 메인 36·갑옷 4·보조손·Curios 전체를 분리·보존. `'원' 지갑(global.RaksWallet)·경험치·계정 정보는 공유`. **`getForgePersistentData()['PlayerPersisted']` 스냅샷**(`raks_inv_*`·`raks_curios_*`·`raks_active_profile`) · `PlayerChangedDimensionEvent` + **10틱 서버 틱 안전망** 전환 · `loggedIn` 초기화/불일치 보정 · `respawned` DeathKeep 연동 · `kubejs:rrpg_boss` 도 `rrpg` 프로파일 |
| `kubejs/server_scripts/RRPG_Continent_Server_v1.js` | 단일 섬 다리(`global.RRPGWorld.srv`) — `isIslandBuilt` · `ensureIsland` · `isInSafeZone` · `buildIsland` 등 |
| `kubejs/server_scripts/RRPG_Portal_Server_v1.js` | 지도 상태(`rrpg:map_state`) · 방문 기록 · 워프 · 길 안내 · 모험가 포탈 귀환 · `/대륙지도` · `/RRPG포탈 초기화` |
| `kubejs/client_scripts/RRPG_Map_Client_v1.js` | 인벤 통합 512×302 + 왼쪽 7탭 독 안의 고퀄 지도 UI(마커·팝업·줌·드래그) |
| `kubejs/client_scripts/RRPG_NavPing_Client_v1.js` | 길 안내 3D 위치 핑 HUD (`W.cli.state().nav` 사용) |
| `kubejs/client_scripts/RpgHud_Client_v1.js` | **RRPG 전용 RPG HUD** — 바닐라 레이어 5종 숨김(`RenderGuiLayerEvent$Pre`) · 체력(흡수·피격) · 마나(법사·도사) · 방어·허기/포만감 · RPG 경험치 바(Lv·EXP·MAX) · 스킬 2종 슬롯(잠김/준비/쿨타임/마나 부족). 생활 월드에서는 취소 0건 = 기본 마크 UI |
| `kubejs/server_scripts/RpgCombatHud_Server_v1.js` | 스킬 2종 쿨타임(`raks_skill_cd_*`) · 직업·레벨·마나를 `rpg:hud_cd` 로 동기화 (변경 시에만 · RpgSkill_Server 미수정) |
| `kubejs/server_scripts/RpgDamageNum_Server_v1.js` | 적 타격 최종 피해(`EntityEvents.afterHurt`) 를 일반/치명타/스킬로 분류해 `raks:dmg_num` 전송 (공격자 + 32블록 RRPG 플레이어) — 몸통~가슴 높이(0.45~0.65h) · 수평 반경 0.45~0.95블록 랜덤 분산(이름표 회피) |
| `kubejs/client_scripts/RpgDamageNum_Client_v1.js` | **플로팅 메이플 스타일 데미지 숫자** — 메이플스토리 볼드 폰트 아틀라스(`assets/kubejs/textures/gui/dmg_maple_*.png`) blit. 2026-12-31 형락님 색 규칙: **일반·스킬 비치명/비백어택 = 흰색**(`dmg_maple_normal` · 1.00배 34px · 0.85초 — "하늘색 스킬은 그냥 물리랑똑같이 흰색"으로 스킬도 일반과 완전히 동일) / 백어택 = 노랑 `!` 1.12배 0.95초 / 치명타 = 보라 `!` 1.40배 + 보라 스타버스트 1.0초 (스킬 치명타는 1.30배 + `dmg_maple_burst_skill`) / 회복 초록 `+` · 마나 파랑 `+` 0.94배 / 본인 피격 빨강 `-` 0.96배. 다크 그림자 패스 · 자릿수 팝/물결/계단 + 포물선 아크 · `RenderGuiEvent$Post` LOWEST 최상단(첫 틱 등록 `TOP_DEFER`) |
| `kubejs/assets/kubejs/textures/gui/dmg_maple_*.png` | 데미지 숫자 스프라이트 아틀라스 — normal(흰) 658×80 · crit(보라)·back(노랑) 697×80 · heal(초록) 720×80 · hurt(빨강) 719×80 · mana(파랑) 720×80 · burst / burst_skill(보라 스타버스트) 128×128. `dmg_maple_skill.png`(하늘)는 2026-12-31 스킬 흰색 통일 뒤 미사용(파일만 남김) |
| `kubejs/assets/kubejs/textures/gui/rrpg_map/` | `starter_map.png` · `island2_map.png` · `island3_map.png` (1024×1024 · 월드 좌표 1:1 대응 · `.mcmeta` blur) · `marker_{village,hunt,portal,boss,dock,player,flag}.png` (16×16) |
| `kubejs/data/kubejs/dimension/rrpg.json` | `kubejs:rrpg` 차원 — 빈 평원 flat(공허), 바이옴 `minecraft:plains` |
| `kubejs/data/kubejs/dimension_type/rrpg.json` | 차원 타입 — 하늘빛 있음 · 몬스터 스폰 광도 `0..15`(낮에도 일부 스폰) · 블록 광원 한도 `0`(랜턴 밑은 스폰 차단) |

- 생성 완료 표식 키는 **`rrpg_built_v14`** 입니다(`W.STARTER_BUILT_KEY`).
  구버전 표식(`rrpg_built_v13` · `v12` · `v11` · `v10` · `v9` · `v8` · `v7` · `v6` · `v5` · `v4` · `v3`)만 있는 서버는 첫 부팅 때 시작 섬 전체를 `fill air` 로 비우고 새 v14 섬을 지으며, 완료 전까지 플레이어는 외해 안전구역 섬 자리 대기 발판(y=120) → 준비되면 마을 중앙 광장으로 이동됩니다.
  - v5(반경 580 동심원·보스 투기장)·v4(반경 300 + 부속 섬): `rrpgFullClearCmds()` 3,416개 `fill air`(±640 · y 38..100)로 비운 뒤 재생성.
  - v3(반경 96): 옛 핵심 영역 101개 `fill air`.
- 모든 `*_leaves` 블록은 `rrpgState()` 가 **`[persistent=true]`** 를 붙여 배치합니다 — 시간이 지나도 사라지지 않습니다.

## 명령어

| 명령 | 동작 |
|---|---|
| `/RRPG` · `/rrpg` · `/모험차원` | RRPG **안전구역 섬 모험가 마을 중앙 광장 `(-999.5, 65, 540.5)`** 로 이동. 떠나기 전 위치·시선각을 기억(이미 RRPG 안이면 덮어쓰지 않음). 생성 중에는 진행률을 안내하고, 안전구역 섬 바닥이 준비되면 중앙 광장에서 기다리게 함 |
| `/생활월드` | 기억한 위치로 복귀. 기록이 없거나 깨져 있으면 오버월드 `spreadplayers` 폴백. **이미 생활 월드(RRPG 밖)면 안내만 하고 이동하지 않음** |
| `/RRPG재생성` · `/rrpg재생성` | OP(권한 2) 전용. **분할 생성 작업을 시작**해 섬을 처음부터 다시 만듭니다(대기 발판 대피 → 전체 영역 `±640` y 38..100 `fill air` → 재생성) |
| `/대륙지도` · `/RRPG지도` · `/rrpg지도` | 인벤 통합 지도 UI 열기 ([rrpg-continent.md](rrpg-continent.md)) |
| `/RRPG포탈 초기화` | OP(권한 2) 전용. 방문 기록·길 안내 초기화 |

- `/생활월드` 복귀 좌표는 `rrpg_return_pos` 에 `dim|x|y|z|yRot|xRot` 로 저장하며, `getYRot()`/`getXRot()` 안전 읽기 헬퍼를 씁니다(`p.yaw`/`p.pitch` 직접 접근 금지).
- 읽을 때 `NaN` · `undefined` · 범위 밖 좌표 · RRPG 차원 · 형식 오류는 모두 폴백 처리합니다. Yaw 는 `-180~180`, Pitch 는 `-90~90` 으로 자릅니다.

## 구역 — 자연형 4구역 (보스 없음)

구역은 섬 중심이나 거리 원호가 아니라 **1구역은 손그림 경계선(`STARTER.meadowEdge`)**, **2~4구역은 다중 시드 가중 보로노이(Voronoi) + fBm 도메인 워핑**으로 정해집니다(`STARTER.zoneSeeds` — 35개 시드, 각 `[x, z, zone, weight]`; 1구역 시드 5개는 보로노이 경쟁에서 빠지고 고도 블렌드에만 참여, 2~4구역 30개가 경쟁).
도메인 워핑이 2~4구역 경계를 ±75블록 물결처럼 흔들어 들쭉날쭉하게 맞물리고, **같은 구역은 하나의 대표 바이옴 색과 바닥 블록**으로 통일됩니다. 1구역 초원은 `meadowEdge` 왼쪽(남서쪽) 전체입니다.

| 구역 | 권장 레벨 | 위치 | 대표 테마 · 월드 바닥 블록 | 안내 문구 |
|---|---|---|---|---|
| 안전지대 (0) | — | **외해 안전구역 섬 「모험가 마을」** `(-1000,540)` · 자연형 비대칭 섬(반경 36.1~55.3) · 시작의 섬과 최소 약 490블록(30.6청크) 바다 간격 | 돌 십자길 · 아늑한 마을 · 벚꽃 | `🛡 [안전지대] 모험가 마을` |
| 1구역 | Lv.1~4 | 흰 선 경계(`meadowEdge`) 왼쪽(남서) 전체 — 북서 해안 만 끝(-352,66)에서 남동 해안(-173,413)까지 | **연두 초원** · `minecraft:grass_block` (벚꽃 포인트는 남서 벚꽃 해안만) | `⚔ [1구역] 초원 (권장 Lv.1~4)` |
| 2구역 | Lv.5~9 | 흰 선 경계 오른쪽 중앙 ~ 남쪽 본섬 | **선명한 숲 초록** · `minecraft:moss_block` (자작나무 숲길은 밝은 초록 나무 포인트) | `⚔ [2구역] 숲 (권장 Lv.5~9)` |
| 3구역 | Lv.10~14 | 북서 덩어리 | **짙은 이끼 청록** · `minecraft:sculk` (호박 늪지대는 호박 포인트) | `☠ [3구역] 어두운 이끼 숲 · 호박 늪지대 (권장 Lv.10~14)` |
| 4구역 | Lv.15~20 | 동쪽 전체 | **잿빛 바위 고원** · `minecraft:tuff` (고대 폐허 터는 폐허 포인트) | `☠ [4구역] 잿빛 바위 고원 · 고대 폐허 (권장 Lv.15~20)` |

- **바닥 통일**: 같은 구역 안에서 지표 블록은 위 대표 블록 하나로 균일하게 깔립니다(이질 색 패치·얼룩 없음). 해안 모래·절벽 암반(`stone`/`deepslate`)·물·도로·광장·랜드마크만 자연스럽게 얹힙니다.
- 보스 구역·보스 POI·투기장은 **없습니다**(`ZONES` 5개 = 안전지대 + 1~4구역, POI 10개 = 마을1·포탈1·사냥터8).
- 구역이 바뀌면 20틱 확인 주기로 플레이어 액션바에 위 띠가 표시됩니다(같은 구역에서는 반복 안내 없음).
- 차원 이동(`PlayerChangedDimensionEvent`) · RRPG 진입 · 공허 구제 때 캐시를 지워 같은 자리로 돌아와도 다시 안내합니다.

## 몹 레벨링 — Remnants: RPG Mobs 담당

2026-12-20 형락님 확정으로 `RRPG_Server_v1.js` 의 거리 기반 몹 레벨 · 스탯 배수 · 커스텀 이름 `[Lv.N]` · `EntityEvents.spawned` 훅을 **전부 제거**했습니다.
- **RRPG 차원(`kubejs:rrpg`)**: `pack/config/remnant_mobs/levels.json` 밴드 **1~60** · `distance_scale 1.0` · `blocks_per_level 128`(차원 원점 기준) · `time` 4일당 +1(최대 +15) · `depth` y=32 아래 12칸당 +1(최대 +8) · `spread ±2`. 섬 설계 구간 `Lv.1~20` 은 지도·표지판의 권장 표기입니다.
- **여전히 `RRPG_Server_v1.js` 가 맡는 보호**: 광장 적대 몹 스폰 차단(`EntityEvents.checkSpawn`) · 20틱마다 광장 적대 몹 정리(`rrpgSweepPlaza`) · 공허 구제 · PvP·블록·폭발 보호 · 구역 안내.

## 섬 설계 — 시작의 섬 (자연형 · 반경 ~580)

핵심 좌표: 중심 `(0,0)` · 기본 반경 580 · 스타트 **모험 대륙 관문 `(-497,68,269)`**(v14 시작 지점 — 서쪽 초원 해안 곶 · 메인 도로 `main` 출발점) · 외해 안전구역 섬 「모험가 마을」 `(-1000,540)` · 출발 포탈 `(-972,540)` · 생활 월드 귀환 포탈 `(-1028,540)` · 외곽 우물 `(-1000,565)` · 훈련 허수아비 `(-999.5, 518.5)`.
섬은 실제 검증 기준 x `-564..604` · z `-512..472` (약 75만 블록²)이며 시작의 섬 본체는 **단일 연결 성분**이고, 안전구역 섬이 서남쪽 외해 `(-1000,540)` 에 **최소 약 490블록(30.6청크) 바다 간격**으로 떨어져 있습니다.

### 해안선 (`starterShapeRadius`)
- 방향 로브(가우시안): 남서 돌출 반도(139°) · 북서 덩어리(-134°) · 동쪽 덩어리(14°) · 북동/남동 어깨.
- 깊은 만: 남쪽 만(105°, 최소 반경 ~367) · 서쪽 만(165°, 반도 목) · 북쪽 만(-92°) · 남동 협만(42°) · 서북 만(-170°) · 북동 협만(-56°) · 남동/북서 작은 만.
- 뾰족한 곶: 남서 반도 끝(133°) · 동쪽(-8°) · 북서(-150°).
- 단위원 위 fBm 워블 2종 + 위치 기반 큰 굴곡(0.0042) · 요철(0.011) · 크렌(0.019)로 반경을 367~609 사이에서 들쭉날쭉하게 만듭니다(±640 텍스처 밖으로 나가지 않도록 최대 f 1.10 상한).
- 해안 절벽 성향(`starterCliffAt`)은 서쪽 곶(183°) · 북서 곶(-130°) · 북동 곶(-32°)에서 높고, 해안 11블록 안에서 cliff>0.35 면 암반 절벽, 4.5블록 안은 모래 해변입니다.

### 높이 (`rrpgHeightAt` = `starterHeightAt`)
- 바다(섬 밖) `TOP_Y=64` · 연못/강 바닥 62(물 63) · 호안 63 · 육지 64~92(실측 최대 80).
- 구역별 기준 고도(v14 확정): 1구역 초원 67.0 → 2구역 숲 74.5 → 3구역 어두운 숲 82.5 → 4구역 늪지 4단 76.5 → 71.8 → 68.0 → 65.8. (이 아래 「해안선·높이」 절의 나머지 수치는 v7 시절 기록입니다 — 현재 값은 상단 v14 블록과 `RRPG_World_Shared_v1.js` 의 `V13DATA` 가 기준.)
- 능선(ridge fBm, 3·4구역에서 높게) · 협곡/고개(`STARTER.gorgeCtrl`, 2→4구역 사이 능선을 가로지르는 통로, 깊이 8.5) · 해안 절벽 단 · 안전지대 평탄(반경 30 + 22블록 블렌드)이 들어갑니다.
- 연못 4곳(`STARTER.ponds`): 연못1 `(-217,203)` (나무 다리) · 거울호수 `(-126,87)` (강줄기 발원) · 이끼 연못 `(-46,-298)` (3구역) · 고원 호수 `(236,-112)` (4구역). fBm 으로 흔든 타원 분지.
- 강줄기(`STARTER.streamCtrl` → `STARTER.stream`, 폭 3블록 half=3 · 호안 5.4 · 블렌드 8.6): 거울호수에서 남쪽 바다로 구불구불 흐르며 z 120~150 구간을 개울 나무 다리가 가로지릅니다.

### 스타트 · POI 10개 (일방향 동선)

**별도 안전구역 섬 「모험가 마을」의 중앙 광장에서 시작해, 동쪽 「모험 대륙 출발 포탈」을 우클릭하면 시작의 섬 서쪽 「모험 대륙 관문」 `(-497, 68, 269)` 으로 넘어갑니다. 관문에서 동쪽 메인 도로(`main`)를 따라 나가면 1구역 사냥터, 이어 2 → 3 → 4구역으로 전진합니다.**

| id | 이름 | 좌표 | 구역 | 권장 레벨 |
|---|---|---|---|---|
| `starter:village` | 모험가 마을 | (-1000, 540) | 안전지대 (0) | 지도 인셋(86,944) → 통합 지도에선 실제 자리 |
| `starter:portal` | 모험 대륙 관문 | **(-497, 269)** | 1구역 | — |
| `starter:hunt1` | 들꽃 초원 마당 | (-393, 366) | 1구역 | Lv.1~4 |
| `starter:hunt2` | 고개 앞마당 | (-276, 431) | 1구역 | Lv.1~4 |
| `starter:hunt3` | 바람 언덕 마당 | (-295, 298) | 1구역 | Lv.1~4 |
| `starter:hunt4` | 남쪽 초원 마당 | (-373, 464) | 1구역 | Lv.1~4 |
| `starter:hunt5` | 중앙 숲 마당 | (-40, 279) | 2구역 | Lv.5~9 |
| `starter:hunt6` | 거목 협곡 마당 | (18, 14) | 2구역 | Lv.5~9 |
| `starter:hunt7` | 서쪽 숲 마당 | (-201, 412) | 2구역 | Lv.5~9 |
| `starter:hunt8` | 동쪽 숲 마당 | (152, 254) | 2구역 | Lv.5~9 |
| `starter:hunt9` | 남쪽 숲 마당 | (6, 453) | 2구역 | Lv.5~9 |
| `starter:hunt10` | 거울 숲 마당 | (-90, 157) | 2구역 | Lv.5~9 |
| `starter:hunt11` | 어두운 숲 중앙 마당 | (-199, -186) | 3구역 | Lv.10~14 |
| `starter:hunt12` | 서쪽 고원 마당 | (-456, -203) | 3구역 | Lv.10~14 |
| `starter:hunt13` | 북쪽 고원 마당 | (-152, -436) | 3구역 | Lv.10~14 |
| `starter:hunt14` | 관문 안쪽 마당 | (-146, 35) | 3구역 | Lv.10~14 |
| `starter:hunt15` | 고대 유적 앞마당 | (-10, -264) | 3구역 | Lv.10~14 |
| `starter:hunt16` | 북서 고원 마당 | (-272, -52) | 3구역 | Lv.10~14 |
| `starter:hunt17` | 늪지 중앙 마당 | (253, -52) | 4구역 | Lv.15~20 |
| `starter:hunt18` | 서쪽 늪 마당 | (-9, -60) | 4구역 | Lv.15~20 |
| `starter:hunt19` | 남서 늪 마당 | (134, 164) | 4구역 | Lv.15~20 |
| `starter:hunt20` | 동쪽 늪 마당 | (467, 44) | 4구역 | Lv.15~20 |
| `starter:hunt21` | 북녘 늪 마당 | (239, -284) | 4구역 | Lv.15~20 |
| `starter:hunt22` | 폐허 앞마당 | (314, 104) | 4구역 | Lv.15~20 |
| `starter:hunt23` | 북서 늪 마당 | (91, -203) | 4구역 | Lv.15~20 |
| `starter:hunt24` | 북동 늪 마당 | (390, -100) | 4구역 | Lv.15~20 |
| `starter:boss` | 늪지 보스 입구 | (500, 38) | 4구역 | 보스 텔포진 |
| `starter:eastdock` | 고대 폐허 부두 | (546, 104) | 4구역 | 2섬 뱃길 |

- **안전구역 섬 「모험가 마을」** `(-1000,540)` · 자연형 비대칭 섬(실제 해안 경계 반경 36.1~55.3 · y=64 평지 · 물가 y=63 모래톱): 중앙 광장(반경 7 · 위에 아무것도 없는 열린 돌바닥 — **스폰 지점**) · 동쪽 `(+28,0)` 모험 대륙 출발 포탈 아치 · 서쪽 `(-28,0)` 생활 월드 귀환 포탈 아치 · 북쪽 훈련 허수아비 구역(울타리 마당 `x -6..6 · z -27..-18`, 허수아비 `(0,-22)`) · 남쪽 외곽 우물·분수대 `(0,+25)` · 네 모서리 소형 집 4채(대장간 `-16,-16` · 잡화 상점 `16,-16` · 여관 `16,16` · 약초 상점 `-16,16`, 7×7 벽 4칸 계단식 지붕) · 랜턴 기둥 20개 · 벤치 4 · 나무 12(벚꽃 8·참나무 4) · 꽃단 16 · 표지판 5.
- **모험 대륙 관문** `(-497,68,269)` (v14): 서쪽 초원 해안 곶. 10×11 도착 마당(y 67) + 아치(반폭 7 · 뾰족 돌벽돌 우클릭 → 안전구역 마을 중앙 광장 귀환) + 표지판 없음. 시작의 섬 메인 도로 출발점.
- **관문 4곳 (v14)**: ① 초원 고개 `(-247,441)` · ② 거목 협곡 아치교 `(-115,45)` · ③ 바위 협곡 관문 `(25,-207)` · ④ 남동 협곡 다리 `(74,167)`.
- **관문 3곳 (v7 기록 — 현행은 위 4곳)**: 2구역 입구 `(-253,240)` · 3구역 입구 `(-99,-65)` · 4구역 입구 `(157,-184)`.
- **랜드마크**(`STARTER.landmarks`): 보초탑 `(280,-180)` (hunt7) · 고대 폐허 제단 2곳 `(306,116)`,`(314,86)` (hunt8) · 잭오랜턴 `(-98,-300)`,`(-72,-292)`,`(-92,-322)`,`(-66,-316)` (hunt6).
- **도로망**(`STARTER.roads` — 카트멀-롬 스플라인, 약 6블록 간격 표본) — 아래 폭·노면 설명은 v7 당시 기록이며 **2026-12-27 개편(폭 +6칸 · 포석 노면 · 프로필 평탄화 · `forestSwamp` 숲→늪 연결로, 도로 25개)** 으로 대체됨:
  - `main` (폭 4.3블록): 광장 → 포탈 → 동북쪽으로 1구역을 가로질러 → 연못1 나무 다리 → hunt3 → 개울 다리 → hunt5 → hunt6 → 고대 폐허 방향 → hunt7 → hunt8.
  - `hunt1`(폭 3.7) · `hunt2`(폭 3.7) · `hunt4`(폭 3.8) 분기 도로, `pond3`·`pond4` 호안 샛길.
  - 모든 8개 사냥터 · 광장 · 관문 3곳이 도로로 연결됩니다(검증: 8개 사냥터 roadDistance ≤ 0, 관문 ≤ 0, 도로 칸 8,600+).
  - 도로면은 **흙길(`dirt_path`) 중심 + 가장자리 자갈(`gravel`)·조약돌(`cobblestone`) 혼합, 중앙 드문 자갈·거친 흙** 입니다.
  - 물을 건너는 곳은 **나무 다리 2곳**: 연못1 다리(x -240..-194 · z 201..205 · 폭 5 판자+난간)와 개울 다리(z 120..150 · 물/호안 칸 전부 판자+난간). 도로 칸 중 물이면서 다리 밖인 칸은 0개입니다.
- **길가 랜턴**: 메인 길 36블록·분기 22~26블록 간격, 구역별 기둥(참나무 → 석재 → 가문비 → 심층암 타일)과 등(랜턴 → 소울 랜턴).
- **사냥터 랜드마크**(`rrpgTaskHunt`): hunt1 꽃밭+참나무·자작나무·벚꽃 한 그루 / hunt2 벚꽃 군락 7그루+분홍 꽃잎+돌 랜턴 / hunt3 자작나무 군락 / hunt4 굵은 참나무 2+이끼 바위+무너진 아치 유적+쓰러진 통나무 / hunt5 어두운 참나무 2+가문비+부러진 기둥 / hunt6 어두운 참나무 2+가문비 2+호박밭 5곳+잭오랜턴+버섯 / hunt7 보초탑+바위+부러진 기둥+고목 / hunt8 심층암 제단 2곳+부러진 기둥+고목.

### 분할 생성기 (`ServerEvents.tick` · `rrpgBuildTick`)

약 272만 블록을 한 틱에 배치하면 서버 워치독이 죽이므로 `ServerEvents.loaded` 는 작업만 예약하고(`rrpgStartBuild` → `RRPG_JOB`), 매 서버 틱이 **5ms 시간 예산 + 800블록 상한** 안에서 조금씩 짓습니다(QuickJS 목 기준 약 3,400틱 · 실제 게임 약 3분, 진행률 10%마다 콘솔 로그·RRPG 플레이어 액션바 안내).

1. **init** — 전체 재생성(force + v6 표식)·v5/v4 마이그레이션이면 광장 위 y=120 에 7×7 대기 발판 + 랜턴을 만들고 RRPG 플레이어를 대피. v5/v4 마이그레이션은 `rrpgFullClearCmds` 3,416개, v3 은 101개 fill 목록 준비.
2. **terrain** — 청크 밴드(30밴드)별로 forceload add → 표면 높이까지 채우기(흙·심층암 기반) · 지표 블록(`rrpgSurfaceId`: 구역 대표 블록 통일) · 물 · 해안 · 도로.
3. **clear** — 옛 섬 fill air 목록 실행(마이그레이션/재생성).
4. **village** — 광장 바닥·분수·기둥·아치·표지판·상점 터·벚꽃나무·캠프.
5. **tasks** — 구조물 작업: 연못/개울 수초 → 다리 2 → **구간 관문 3곳(표지판 3개)** → 길가 랜턴 → 사냥터 1~8 랜드마크(보스 투기장 없음).
6. **scatter / plants** — 구역별 산개 장식(나무·바위·부러진 기둥·잔해·호박)과 들풀·꽃(1·2구역의 잔디·이끼 위). 구역별 통일 테마: 1 연두 초원(+벚꽃 포인트), 2 숲 초록, 3 이끼 청록(+호박), 4 잿빛 고원. **v10 구역 혼합 방지**: 산개 장식은 중심+반경 6블록 8방향, 풀·꽃은 반경 2블록이 모두 같은 구역(`starterZoneMarginOk`)일 때만 심습니다.
7. **finish** — `rrpgBuildChecks()` **200곳**을 `rrpgBlockIdAt` 으로 대조(`rrpgVerifyBuild`), 성공 시 `rrpg_built_v14='1'` 저장 · `forceload remove` 30밴드 · 대기 중이던 플레이어를 광장으로 복귀 · 완료 로그.
- 표지판은 `rrpgPlaceSign` 이 **블록(oak_sign[rotation=N])을 네이티브 setBlock 으로 먼저 세운 뒤** `setblock ... {front_text:…}` 명령으로 문구를 덧입힙니다(코드 내 setblock 명령 사용처는 이 1곳뿐).

### 낮 스폰 점검 (`dimension_type/rrpg.json`)
`monster_spawn_light_level = 0..15`, `monster_spawn_block_light_limit = 0` — 낮에도 일부 적대 몹이 스폰되며, 블록 광원(랜턴·모닥불) 바로 아래는 스폰되지 않습니다. 광장 안은 `EntityEvents.checkSpawn` 으로 적대 몹 스폰 자체를 막습니다.

## 보호 · 구제 · 안내 요약

| # | 기능 | 동작 |
|---|---|---|
| 1 | **공허 추락 구제** | RRPG 차원에서 `y < 20` 이면 매 틱 낙하 거리·속도 초기화 후 안전구역 마을 중앙 광장 `(-999.5, 65, 540.5)` (재생성 중이면 대기 발판 y=121)으로 즉시 이동 + 안내 |
| 2 | **섬 보호 — 캐기/설치** | `BlockEvents.broken` · `BlockEvents.placed`: RRPG 차원 비-OP · 비-크리에이티브(또는 플레이어가 아닌 설치)를 차단. OP/크리에이티브는 편집 가능. 2초에 한 번만 안내 |
| 3 | **섬 보호 — 폭발** | `ExplosionEvent$Detonate` 에서 `getAffectedBlocks().clear()` — RRPG 의 크리퍼·TNT 등은 블록을 부수지 못함. OP/크리에이티브가 원인인 폭발은 허용 |
| 4 | **안전구역 적대 몹 스폰 차단** | `EntityEvents.checkSpawn`: RRPG · 적대 몹 · 안전구역 섬(`inSafeIsland` + `r ≤ SAFE_R+0.5`) 안이면 스폰 취소(위더 등 보스급 제외) |
| 5 | **안전구역 침입 차단/제거** | 20틱마다 RRPG 엔티티를 훑어 안전구역 섬(`inSafeIsland` + 반경 SAFE_R+6)의 적대 몹을 `discard()`. 플레이어·비적대 동물·훈련 허수아비(`rrpg_dummy`)는 그대로 |
| 6 | **안전구역 PvP 차단** | `AttackEntityEvent` · `LivingIncomingDamageEvent`: RRPG 안전구역 섬(공격자 또는 대상이 `inSafeZone`)에서 플레이어끼리의 근접·투사체 PvP 취소 |

- 차원 이동 훅: `PlayerEvent$PlayerChangedDimensionEvent` → 구역 캐시 초기화, `persistentData.rrpg_last_dim`(`rrpg`/`life`) · `rrpg_in_dimension` 기록, 향후 RPG 스탯 연동 지점 `rrpgOnRpgDimensionState(player, inRrpg)` 호출.

## 🎮 RRPG 전용 RPG HUD · 전투 HUD (2026-12-22)

RRPG 차원(`kubejs:rrpg`)에 들어가면 바닐라 하트 · 방어구 · 허기 · 경험치 바가 **RPG HUD** 로 바뀌고, 생활 월드로 나가면 **100% 기본 마인크래프트 UI** 로 돌아갑니다.

| 파일 | 역할 |
|---|---|
| `client_scripts/RpgHud_Client_v1.js` | `RenderGuiLayerEvent$Pre`(취소 가능 · LOWEST)에서 RRPG 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)일 때만 바닐라 `player_health` · `armor_level` · `food_level` · `experience_bar` · `experience_level` · `hotbar` 6종과 AppleSkin 오버레이 6종(`appleskin:food_offset` · `hunger_restored` · `saturation_level` · `exhaustion_level` · `health_offset` · `health_restored` — jar 바이트코드 실측)을 취소. 크로스헤어 · 채팅 · 보스바 · 액션바 · 공기 · 탈것 체력은 유지. `RenderGuiEvent$Post`(LOW)에 RPG HUD 를 그린다. 스킬 5칸: 38 설계 단위(46→38 · 간격 7→5 · 아이콘 34→28 · 타일 텍스처 58→52) · `SLOT_TOP_D` 23.5 로 체력바·포션 바로 위 3~6px 밀착 |
| `server_scripts/RpgNoHunger_Server_v1.js` | 모험·보스 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`) 배고픔 기능 제거 — 매 틱 플레이어 FoodData 를 `foodLevel 20 · saturation 0 · exhaustion 0` 고정(허기 소모 0 · 포만감 소스 0) · `LivingHealEvent` 에서 배고픔 자연 회복 서명(`heal(1.0)` · foodLevel ≥ 18 · saturation ≈ 0 · 재생 효과 없음)만 취소. 포션(`setHealth`) · 회복진/성직자 힐(`setHealth`) · 치유 포션(`heal 4/8/16`) · 재생 효과 · 음식의 상태효과는 그대로. `naturalRegeneration` 게임룰은 공유라 건드리지 않고 생활 월드 100% 무간섭 |
| `server_scripts/RpgCombatHud_Server_v1.js` | 매 틱 플레이어의 `raks_job` · `raks_rpg_level` · `raks_job_mana` · `raks_skill_cd_<id>` 를 읽어 서명이 바뀐 플레이어에게만 `rpg:hud_cd` 전송 (`job · level · mana · manaMax · inRrpg · s0/s0rem/s0cd · s1/s1rem/s1cd`). 로그인 · 부활 · 로그아웃 · `PlayerChangedDimensionEvent` 에서 서명을 비워 즉시 재전송. `RpgSkill_Server_v1.js` 는 건드리지 않음 |
| `server_scripts/RpgDamageNum_Server_v1.js` | `EntityEvents.afterHurt`(=`LivingDamageEvent$Post` · 최종 피해)로 피해를 모아 다음 틱에 분류·전송. 스킬은 같은 틱에 새로 시작된 쿨타임으로 판별, 치명타는 ① 바닐라 낙하 치명타 조건 ② 도적 패시브 ×1.5(`LivingDamageEvent$Pre` HIGHEST↔LOWEST 전후 비율) ③ `RpgAccessory_Server` 의 `S.srv.critMarks` 표시(모든 직업). 숫자 생성 위치(2026-12-25 형락님 "이름표에 가려서 잘 안 보임" 수정) = 몸통~가슴 높이 `0.45~0.65×bbHeight` 랜덤 · 수평은 타격점 중심 반지름 `0.45~0.95`블록 랜덤(방향 랜덤)으로 흩어져 머리 위 이름표·체력바와 겹치지 않는다. `raks:dmg_num` (`x · y · z · d · k` n/c/s · `s` 스킬id · `e` 대상id) 를 공격자와 32블록 안 RRPG 플레이어에게만. `RpgSkillFx.combat` 타격 스파크 훅 유지 |
| `client_scripts/RpgDamageNum_Client_v1.js` | **메이플 스타일 데미지 숫자** — 마크 폰트(`drawString`)·`g.fill` 없이 메이플스토리 볼드(Maplestory Bold) 폰트로 만든 스프라이트 아틀라스 3장(`dmg_maple_normal.png`·`dmg_maple_crit.png`·`dmg_maple_burst.png`)을 `g.blit` 로 그린다. 일반 = 칸 34px(잉크 ≈ 24px) 주황→황금 그라데이션 `#FF7A10→#FFDD4C` + 위쪽 밝은 노랑/흰 광택 `#FFFBD6` + 두꺼운 다크 브라운 라운드 외곽선 `#5A2408→#220C02` + 드롭 섀도. 치명타 = 1.40배(칸 48px) 핑크/화이트 코어→마젠타→네온퍼플 `#FF5CD9→#C94BFF→#7A2BFF` + 흰 링 + 짙은 보라 이중 외곽선 + 12갈래 스타버스트(190ms · 0.55→1.35배). 스킬 피해도 일반과 같은 흰색(치명타일 때만 보라) — 2026-12-31 색 규칙은 상단 파일 표 참조. 자릿수 연출 = 팝인 지연 12ms(0.50→1.35→1.0 / 0.60→1.12→1.0) · 물결 24/210ms(7px·10px) · 짝/홀 계단 2·3px · 전체 포물선 아크 28/36px · 가로 흐름 14px. 페이드아웃은 `RenderSystem.setShaderColor(1,1,1,alpha)`(blit 전 `enableBlend`+`defaultBlendFunc` 가드). 0.85초(치명타 1.0초) 수명, 같은 대상 0.28초 내 다중 타격은 좌우/위 오프셋 순환, 동시 최대 48개. **최상단 레이어**: `RenderGuiEvent$Post` LOWEST 리스너를 로드 때가 아니라 첫 클라이언트 틱에 등록(`TOP_DEFER`)해 이름표(`RpgLevel_Client`, 알파벳 L) · HUD · 채팅 카드 뒤 화면 맨 마지막에 그린다. `kubejs:rrpg` · `kubejs:rrpg_boss` 전용, 생활 월드 100% OFF |

- **HUD 구성**: 좌측 아래 — RPG 체력바(`HP 현재 / 최대` · 흡수 금색 분량 + `+N` · 피격 시 흰 섬광·테두리·1px 흔들림 · 30% 이하 붉은 맥박), 마나바(법사·도사 `manaMax > 0` 일 때만 · 사용 직후 파란 번쩍임 · 20% 이하 보라), 방어력·허기/포만감 소형 칩(허기 칩 아래 금색 선 = 포만감/20). 핫바 바로 위 — RPG 경험치 바(182px · `Lv.X` · `EXP 현재 / 필요` · 만렙 `MAX` · 25% 눈금 3개). 우측 아래 — 현재 직업 스킬 2종 슬롯(준비 = 밝은 테두리 + 에메랄드 점 / 쿨타임 = 어두운 덮개 + `3.2` 카운트다운 + 하단 게이지 / 잠김 = `Lv.5` / 마나 부족 = 파란 `마나 부족` / 발동 직후 금빛 테두리 번쩍임 · 키캡에는 스킬 탭(SkillTabCore.bindingOfSkill)에서 유저가 지정한 단축키 라벨 `R`·`M4` 등을 짧게 표시, 미지정이면 빈 키캡 프레임).
- **마나 HUD 통합**: 기존 `RpgSkill_Client_v1.js` 의 좌측 아래 마나 바(120×10)는 `RpgHud_Client_v1.js` 로 합쳤다. `RpgSkill_Client_v1.js` 는 구르기 신호만 남긴다(중복 표시 없음).
- **표시 규칙**: `Screen` 열림 · F1(`hideGui`) · RRPG 밖에서는 HUD·팝업을 그리지 않는다. 스킬 슬롯은 직업이 있을 때만. 체력·방어·허기는 클라 플레이어에서 바로, 레벨·경험치·직업·마나는 `rpg:state`, 쿨타임은 `rpg:hud_cd` 에서 읽는다.
- **새 단축키 없음**. `RpgSkill_Server_v1.js` · `RpgLevel_Server_v1.js` · `Menu_Client_v1.js` · `RpgWeapon_*` 무수정.

## 🪦 RRPG 사망 인벤세이브 · 무덤 차단 (2026-12-23)

`kubejs:rrpg` 차원에서 죽으면 **인벤토리(핫바·방어구·보조손)와 Curios 장신구가 그대로 남고**, 드롭 0 · 무덤(`gravestone`) 0 으로 부활합니다. 생활 월드 등 다른 차원의 사망은 기존 무덤·드롭 동작을 100% 유지합니다.

- **원인(모드 바이트코드 확인)** — gravestone 1.0.40 은 `LivingDeathEvent`(LOWEST)에서 `Death.fromPlayer` 로 인벤 참조를 담고, `LivingDropsEvent`(LOWEST)에서 `Death.processDrops` 후 자체 `PlayerDeathEvent` 를 post → `events.DeathEvents`(LOWEST)가 `GameRules.RULE_KEEPINVENTORY` 가 true 면 return, false 면 무덤 블록 배치 + `removeDrops()`. keepInventory 게임룰은 차원 공통이라 RRPG 만 켤 수 없습니다.
- **해결(`RRPG_DeathKeep_Server_v1.js`)**
  1. `LivingDeathEvent`(LOWEST · 취소된 사망은 건너뜀) — 게임룰 keepInventory 가 꺼져 있을 때만, 드롭 전에 **슬롯 0~40 직접 순회(`inv.getItem(slot)` → `st.save(ra)` + `Slot` 바이트)** 로 인벤 CompoundTag 배열 + Curios 칸별 `ItemStack.save` 를 **`getForgePersistentData()['PlayerPersisted']`** 에 저장. ★ 실기 `Inventory.save(ListTag)` 는 KubeJS `CollectionTagMixin`(ListTag→`NativeJavaList(RAW_LIST<Tag>)`) + Rhino `Context.jsToJava` 의 List 분기로 인자가 `ArrayList` 가 돼 `ClassCastException: Cannot cast java.util.ArrayList to net.minecraft.nbt.ListTag` 로 실패한다 → ListTag 를 메서드 인자로 넘기지 않고 JS 배열을 `root.put(key, 배열)`(NBTWrapper.wrap→ListTag) 로 저장, 복원도 `getCompound(i)` + `ItemStack.parse` 로 한다.
     - `PlayerPersisted` 는 NeoForge `ServerPlayer.restoreFrom` 이 `PlayerEvent.Clone` 때 새 플레이어로 복사해 주는 자리 — 같은 세션 부활·로그아웃 뒤 재접속 부활 모두 살아남습니다.
     - ⚠ 2026-12-24 수정: KubeJS `player.persistentData` 는 `KubeJSPersistentData` 라는 다른 태그라 리스폰에서 복사되지 않는다(구버전 저장분은 읽어서 forge 쪽으로 이관).
  2. `LivingDropsEvent`(HIGHEST) — 스냅샷이 있는 RRPG 사망이면 드롭 목록을 비우고 취소 → 뒤 리스너(receiveCanceled=false)인 gravestone(LOWEST) 이 이벤트를 못 받아 무덤·기록·사망의서가 생기지 않고, 드롭도 0.
     - Curios(HIGHEST)는 같은 우선순위라 먼저 돌면 장신구 칸만 비우고 드롭은 취소로 버려짐 → 스냅샷으로 복원. 우리가 먼저 돌면 칸이 남아 Clone 으로 넘어오고 복원은 빈 칸만 채워 중복 0.
  3. `PlayerEvents.respawned` — 새 플레이어에서 **빈 칸에만** 슬롯별 `ItemStack.parse` 로 복원한다. Slot 번호는 바닐라 `Inventory.save` 와 동일(메인 0~35 · 갑옷 100~103 · 보조손 150=byte -106)이고 `inv.getItem/setItem` 의 compartments 순서(0~35 메인 · 36~39 갑옷 · 40 보조손)로 변환해 **갑옷·보조손이 메인 인벤이 아니라 원래 착용 칸으로** 돌아간다(2026-12-24 3차: 형락님 `"죽으면 갑옷같이 착용한것들은 다벗어버리네"` — 실패한 `inv.load` 뒤 비상 드롭 스냅샷 경로가 갑옷을 메인 인벤에 넣던 문제). Curios: 타입·칸별 빈 칸만 `setStackInSlot` → 스냅샷 키 제거 + `inventory.setChanged` · `inventoryMenu/containerMenu.broadcastChanges` 로 클라 동기화.
  4. `PlayerEvents.loggedIn` — 스냅샷이 남은 채 살아 있는 플레이어면(부활 이벤트를 못 거친 경우) 즉시 복원, 죽은 화면으로 돌아온 경우는 부활 때 복원.
  5. 다른 차원 사망은 가로채지 않으며, RRPG 잔여 스냅샷이 있으면 그때 정리합니다. keepInventory 게임룰이 켜져 있으면 바닐라·gravestone·Curios 가 이미 인벤을 지키므로 손대지 않습니다.
  6. **비상 스냅샷(2026-12-24 2차)** — `LivingDeathEvent` 훅을 못 타 스냅샷이 비어 있어도, `LivingDropsEvent`(HIGHEST) 시점의 드롭 목록(`ItemEntity.getItem()`)에서 `ItemStack.save` 로 스택을 건져 `rrpg_keep_dropitems` 에 보관한 뒤 목록을 비우고 이벤트를 취소합니다(keepInventory 게임룰이 켜져 있으면 개입하지 않음). 부활 때 `restoreIfPending` 이 빈 칸 → `add` 순으로 되돌립니다.
  7. **틱 안전망(2026-12-24 2차)** — `ServerEvents.tick` 20틱(1초)마다 online 플레이어 중 살아 있고 대기 스냅샷이 있는 사람을 `restoreIfPending` — `respawned` 이벤트를 놓쳐도 복원.
  8. **차원 판정 정규화** — `level.dimension` 이 `ResourceLocation` · `ResourceKey` · 함수 · `'ResourceKey[minecraft:dimension / kubejs:rrpg]'` 문자열 어느 형태여도 `'kubejs:rrpg'` 한 토큰으로 정규화(`normalizeDimId`). `kubejs:rrpg_boss` 도 RRPG.
- 경험치 오브는 기존대로 사망 위치에 떨어집니다(인벤세이브 범위 밖).

## 🎒 생활 ↔ RRPG 인벤토리 완전 분리 (2026-12-23 · 2026-12-24 수정)

차원에 따라 플레이어 인벤토리를 **두 개의 독립 프로파일**로 완전히 나눕니다. `kubejs:rrpg`·`kubejs:rrpg_boss` 에서는 RRPG 인벤만, 그 외 모든 차원(`minecraft:overworld`·`the_nether`·`the_end` 등)에서는 생활 인벤만 보입니다.

- **프로파일** (`isRrpgProfileDim`)
  - `life` — `kubejs:rrpg` · `kubejs:rrpg_boss` 를 제외한 모든 차원
  - `rrpg` — `kubejs:rrpg` · `kubejs:rrpg_boss` 차원 전용
  - 차원 id 는 `normalizeDimId` 로 정규화(ResourceLocation · ResourceKey · 함수 · `ResourceKey[...]` 문자열 모두 `'ns:path'` 로). `level.dimension` 프로퍼티가 어떤 형태로 읽히든 `entityDimId` 는 `level` → `getLevel()` → `level()` → `getLevelKey()` → `levelKey` 순으로 시도.
- **분리 대상**: 메인 36칸 + 갑옷 4칸 + 오프핸드 1칸(`Inventory.save/load`) + **Curios 장신구 슬롯 전체**(모든 타입·칸 `ItemStack.save`). 배낭(아이템)은 각 인벤 안에 들어 있으므로 별도 로직 없음.
- **공유 유지**: **`'원' 지갑(`global.RaksWallet` — `server.persistentData` 의 `raks_wallet`)** · 채팅/우편/직업/레벨/스킬/칭호 등 계정 정보 · **경험치(변경 없음)**.
- **저장 위치 (2026-12-24 수정)**: **`player.getForgePersistentData()['PlayerPersisted']`** — NeoForge `Entity.getPersistentData()`(NBT `NeoForgeData`) 이고 `ServerPlayer.restoreFrom` 이 이 안의 `PlayerPersisted` 복합태그만 새 플레이어로 복사한다 → 사망·리스폰·차원 이동·로그아웃·재접속 모두 안전.
  - ⚠ KubeJS `player.persistentData` 는 별도 태그(`KubeJSPersistentData`, `EntityMixin.kjs$getPersistentData`)라 **리스폰에서 복사되지 않는다** → 1.5.39 가 그 안에 넣어 둔 `PlayerPersisted` 는 처음 열 때 통째로 forge 쪽으로 이관(이관 후에는 KubeJS 쪽에 쓰지 않음).
  - `raks_inv_life` / `raks_curios_life` · `raks_inv_rrpg` / `raks_curios_rrpg` — 프로파일별 스냅샷 (확보한 인벤: 슬롯별 CompoundTag ListTag — `Slot` 0~35 메인 · 100~103 갑옷 · 150 보조손 · Curios: `[{Identifier, Index, Stack}]`). 2026-12-24 3차: `Inventory.save/load(ListTag)` 의 `ClassCastException(ArrayList→ListTag)` 를 피해 `st.save(ra)`+`tag.putByte('Slot', byte)`+`inv.setItem(순회 인덱스, st)` 로 직접 직렬화/복원 — 차원 전환에서도 갑옷·보조손이 착용 칸 그대로 복원된다.
  - `raks_active_profile` — `'life'` 또는 `'rrpg'`, **지금 실제로 들고 있는 인벤이 어느 프로파일인지**
  - `raks_carry_<profile>` — 전환 순간 커서에 있어 인벤에 못 넣은 스택(`ItemStack.save`). 그 프로파일로 돌아올 때 인벤으로 돌려주고, 자리가 없으면 바닥에 떨어뜨림
- **전환 규칙(`switchProfile(player, target)`)**
  1. **`active === target` 이면 NO-OP** — 중복 전환 이벤트·같은 프로파일 차원 이동(예: 오버월드→네더)에서 절대 덮어쓰지 않음.
  2. 전환 직전 **커서(`containerMenu.carried`)** 스택은 현재(active) 프로파일에 귀속 — 인벤 빈 칸/같은 스택에 `add`, 못 넣은 나머지는 `raks_carry_<active>` 보관(또는 바닥 드롭) → 복사·유실 0, 다른 프로파일 커서로 새지 않음.
  3. 현재 인벤 + Curios 를 active 키에 완전 직렬화 저장 — 인벤·Curios 중 하나라도 실패하면 비우지 않고 전환 중단(기존 스냅샷 유지).
  4. 인벤(`clearContent`)·Curios(전 타입·칸 `setStackInSlot(EMPTY)`) 비움 → target 스냅샷이 있으면 복원(`Inventory.load` · 빈 칸만 `setStackInSlot`), 없으면 **빈 인벤으로 시작**(첫 RRPG 진입 시 직업 선택 기본 무기 지급 흐름과 자연 호환).
  5. `raks_active_profile = target` · `inventory.setChanged()` · `inventoryMenu/containerMenu.broadcastChanges()` 로 클라 즉시 동기화 · 액션바 `생활 인벤토리` / `RRPG 인벤토리` 전환 안내.
- **이벤트(`DimensionInvSplit_Server_v1.js`) — 이중 안전망**
  - `PlayerChangedDimensionEvent` — `isRrpgProfileDim(to)` 에 따라 `switchProfile(player, 'rrpg' / 'life')`.
  - **`ServerEvents.tick` 10틱(0.5초)마다 `reconcile`** — 현재 차원의 프로파일 vs `raks_active_profile` 불일치를 감지해 전환. `/tp`·`/rrpg`·`/생활월드`·포탈·`teleportTo`·리스폰 등 어떤 경로로 움직여 이벤트를 놓쳐도 0.5초 안에 맞춘다(죽은 플레이어는 건드리지 않음).
  - `PlayerEvents.loggedIn` — `raks_active_profile` 이 없으면(첫 접속·업데이트 직후) **현재 차원 프로파일로 초기화만 하고 인벤은 그대로 보존(100%)**. 차원과 어긋나 있으면(살아 있을 때만) 안전하게 전환, 죽은 화면 재접속은 `respawned` 로 넘김.
  - `PlayerEvents.respawned` — 다른 프로파일 차원에서 부활하면 전환(아래 DeathKeep 연동). 같은 프로파일 부활은 NO-OP 이라 DeathKeep 복원·생활 무덤과 겹치지 않음.
  - `PlayerEvents.loggedOut` — 정상 로그아웃에서는 아무것도 쓰지 않음(현재 인벤이 곧 최신, 중복 덮어쓰기 방지). 프로파일·차원이 어긋난 비정상 상태일 때만(살아 있고 DeathKeep 대기 스냅샷 없음) 그 자리에서 정합.
- **`RRPG_DeathKeep_Server_v1.js` 와의 연동**
  - RRPG 프로파일 사망: DeathKeep 이 `LivingDeathEvent`(LOWEST) 에서 `rrpg_keep_inv/curios` 스냅샷 → 드롭 0·무덤 0. `kubejs:rrpg` 부활이면 이 스크립트는 NO-OP, DeathKeep 이 `respawned` 에서 복원.
  - RRPG 사망 후 **생활(오버월드) 부활** / **죽은 화면 재접속 후 부활** / **부활 때 `PlayerChangedDimensionEvent` 가 `respawned` 보다 먼저 오는 경우**: 전환 직전 `global.RRPGWorld.srv.deathKeep.restoreIfPending` 으로 대기 스냅샷을 먼저 복원(settle)한 뒤 그 아이템을 `rrpg` 프로파일로 저장하고 `life` 프로파일을 불러온다 → 섞임·복사·유실 0. 두 스크립트의 리스너 등록 순서가 어느 쪽이어도 안전(둘 다 QA). 복원이 끝나지 않은 대기 스냅샷이 남아 있으면 전환을 보류하고 다음 기회에 처리.
  - 함께 지키는 규칙: **`rrpg` 프로파일 사망 시 인벤세이브(드롭 0 · 무덤 0 · Curios 보존) 100% 유지**, `life` 프로파일 사망 시만 기존 무덤 동작 유지.
  - 생활 월드 사망: 이 스크립트는 아무것도 하지 않고, 생활 스냅샷이 남아 있어도 다음 RRPG 진입 때 현재(빈) 인벤으로 덮여 무덤과 중복되지 않음.

## 생성 확인 (QA)

- `rrpg_qa/run_qa.py` — RRPG_Server_v1.js QuickJS 테스트 629개: 등록·지형·구역·도로망·표면 통일 · 실제 분할 생성 3,412틱/2,721,099블록 전수 대조 · 건물/랜드마크/다리/관문/표지판 · 업그레이드/재생성 · 명령어/복귀 좌표 · 몹 레벨링 제거 · 구역 안내 · 보호.
- `rrpg_continent_qa/run_qa.py` — 지도 데이터·포탈·방문 기록·워프·길 안내·인벤 지도 UI 171개 (+ 미리보기 PNG 렌더).
- `rrpg_navping_qa/run_qa.py` — 3D 위치 핑 HUD 78개.
- `dmgnum_qa/run_qa.py` — 메이플 스타일 데미지 숫자 131개 (클라 85 · 서버 46) + 아틀라스 PNG 검사: 최상단 레이어(첫 틱 등록 · 이름표 콜백 뒤) · 아틀라스 blit UV(0~9) · 치명타 1.40배 · 스타버스트 190ms · 자릿수 팝 지연/물결/계단 · 포물선 아크 28/36px · 셰이더 알파 페이드 · 0.85/1.0초 수명 · 겹침 오프셋 · 48개 상한 · RRPG 전용 필터 · 서버 몸통 높이(0.45~0.65h) + 수평 반경(0.45~0.95블록) · 분류/수신자/RpgSkillFx 훅. 미리보기: `downloads/RRPG_메이플스타일_데미지숫자_미리보기.png`.
- `rpghud_qa/run_qa.py` — RPG HUD · 경험치바 · 스킬 쿨타임 · 데미지 숫자 176개 (클라 121 · 서버 55): 바닐라 레이어 5종 취소/생활 월드 미취소 · 체력·마나·경험치·칩·스킬 슬롯 상태 계산/표시 · 스킬 탭 단축키 키캡 라벨(SkillTabCore 연동) · 3D 투영/상승/페이드/겹침 오프셋 · `rpg:hud_cd` 변경 시에만 전송 · `rpg:dmg_pop` 분류/수신자. 미리보기: `downloads/RRPG_전투HUD_및_경험치바_미리보기.png` · `downloads/생활월드_기본마크_HUD_참고.png`.
- `menu7_qa/run_qa.py` — 7탭 독·메뉴 통합 503개.
- `safeisland_qa/run_qa.py` — RRPG 안전구역 섬(v9 조건 유지 · v10 생성 키) QuickJS 105검사: 자연형 비대칭 섬 모양·시설 여유 7.01블록·본섬 간격 490.1블록·모래톱·바위·v9→v10 전체 재생성 마이그레이션.
- `rrpg_meadow_qa/run_qa.py` — v10 초원·숲 경계 · 혼합 방지 QuickJS 91검사: 흰 선 기준 점열과 `meadowEdge` 양방향 거리(최대 0.2 / 2.15블록) · 선 좌우 9블록 구역(55곳) · 면적 · POI·관문·랜드마크·도로 24개 일치 · 실제 생성 블록 전수 혼합 감사(초원 전용/숲 전용 블록 교차 0 · 지표 교차 0 · 잎 귀속 불일치 0) · 산개·식물 목표 정확 달성.
- `deathkeep_qa/run_qa.py` — RRPG 사망 인벤세이브 QuickJS 통합 82검사 (default 74 · oursFirst 8): RRPG 사망 시 인벤(메인·갑옷·보조손)·Curios 보존, 드롭 0, 무덤 0·DeathManager 기록 0, 부활 복원(복사·유실 0), respawned 중복 실행 안전, 죽은 화면 로그아웃→재접속→부활, 살아 있는 재접속 loggedIn 복원, 사망 취소(부활기) 시 무덤·스냅샷 없음, 생활 월드 사망 무덤·기록·장신구 additionalItems 정상, keepInventory 게임룰 true 시 미개입, RRPG 몹 드롭 유지, Curios 우선순위 양방향 안전.
- `invsplit_qa/run_qa.py` — QuickJS 498검사 + **실제 KubeJS Rhino(`dev.latvian.mods.rhino` 2101.2.7) 106검사**(`RhinoInvSplitCheck.java` · `rhino_mocks.js` · `rhino_stub/rhinostub/*.java` — 진짜 Rhino Context + 실제 MC 1.21.1 `CompoundTag/ListTag` + `RemapForJS`/`RemapPrefixForJS` 자바 스텁으로 빈 프로퍼티·String→Class→enum·JS 함수→Consumer 변환을 그대로 통과; 비상 스냅샷·틱 안전망·ResourceKey 차원 형태·keepInventory 미개입 포함) — QuickJS 통합 498검사 (default 249 · reversed 249 — 스크립트 리스너 등록 순서 양방향): ① 기존 생활 유저 첫 로그인 100% 보존·`active='life'`(RRPG 첫 로그인 포함) ② `life→rrpg`(생활 스냅샷 저장, RRPG 빈 인벤 시작) ③ RRPG 무기·포션·갑옷·보조손·Curios 6종 착용 후 `rrpg→life` 정확 복원·섞임 0 · 네더 등 비-RRPG 차원 공용(NO-OP) ④ 재진입 시 RRPG 정확 복원 ⑤ 같은 프로파일 연속/중복 전환 이벤트 NO-OP(스냅샷·동기화·액션바 0) ⑥ 커서 스택(자리 있음·가득 참 stash→바닥 1회·RRPG 커서 격리, 복사·유실 0) ⑦ RRPG 사망→RRPG 리스폰·오버월드 리스폰·죽은 화면 재접속·차원 이벤트 선행·살아 있는 재접속 (DeathKeep 연동, 섞임·복사·유실 0 — 목이 실제 `ServerPlayer.restoreFrom` 처럼 NeoForge persistentData 의 `PlayerPersisted` 만 복사하고 KubeJS persistentData 는 버림) ⑧ 생활 월드 사망 무덤 100% 유지·무덤 복사 0 ⑨ `global.RaksWallet` '원' 지갑 차원 이동 후에도 그대로 공유 ⑩ `loggedIn`/`loggedOut` 불일치 안전 처리·키 위치(`getForgePersistentData()['PlayerPersisted']` 하위) ⑪ `kubejs:rrpg_boss` 도 `rrpg` 프로파일(생활↔보스 왕복) ⑫ 틱 안전망(이벤트를 놓쳐도 10틱 안에 전환·죽은 플레이어 보류) ⑬ 1.5.39 KubeJS persistentData 저장분 → NeoForge persistentData 이관.
- `audit_qa/run_all.py` — 레지스트리·린트·채널·로드 스모크 9/9.

## 🏝️ 2번째 섬 「잿빛 왕관」 (Lv.21~40 · 5~8구역) — 2026-12-28

**자연 실루엣 월드맵 v2**(`worldmap_v2_natural_work/island2_nat.py`)의 2번째 섬을 `kubejs:rrpg` 차원에 구현했습니다. 시작의 섬(`rrpg_built_v14`)과 완전히 분리된 데이터·생성기·표식 키(`rrpg_built_i2_v1`)를 씁니다. 새 모드 0개 — 기존 Biomes O' Plenty · Cataclysm · 바닐라 블록만 사용하며, 표지판(`*sign`) 0기 · 삼두 드래곤 표기/배치 0건 · 부속 섬 0개입니다.

### 좌표 (world = local + `(3000, -650)`)

| 항목 | local | world | 비고 |
|---|---|---|---|
| 섬 중심 · 배치 | `(0, 0)` | **`(3000, -650)`** | 육지 bbox world x `2009..3945` · z `-1355..-105` · 시작 섬과 간격 **1,528블록** |
| 모래 관문 (서쪽 도착 부두 · 귀환 아치) | `(-901, 169)` · 아치 `(-906, 169)` | `(2099, -481)` · 아치 `(2094, 77, -481)` | 광장 y=69 · 잔교 shore `(-941,169)`=world `(2059,-481)` → pierEnd `(-978,169)`=world `(2022,-481)` |
| 시작의 섬 고대 폐허 부두 아치 | — | **`(543, 71, 104)`** | 고대 폐허 부두 POI `(546,104)` · 잔교 끝 `(556,104)` · 도착 지점 `(551.5, 66, 104.5)` |
| 관문 ① 바람의 고개 | `(-331, -25)` | `(2669, -675)` | y=81 · 5↔6구역 · 바람 산맥 고개 |
| 관문 ② 잿불 고개 | `(183, -27)` | `(3183, -677)` | y=90 · 6↔7구역 · 현무암·잿불 능선 |
| 관문 ③ 심연의 문 | `(531, -45)` | `(3531, -695)` | y=99 · 7↔8구역 · 흑요석 절벽 문 |
| 사구 신전 | `(-520, -50)` | `(2480, -700)` | y=70 · 4단 피라미드(꼭대기 금 블록 y=87) · 남쪽 입구 아치 · 제실 `altar_of_amethyst` |
| 오아시스 | `(-468, -14)` | `(2532, -664)` | 물못 rx12×rz9 수면 y=69 · 야자수 8그루 · 사냥터 2 마당 바로 옆 |
| 얼어붙은 협곡 서리 감옥 폐허 | `(10, -380)` | `(3010, -1030)` | y=87 · 27×27 바닥 · 뾰족 아치 · 감시탑 4 · 철창 감옥 · 중앙 제단 |
| 빙하 / 빙호 | 빙하 `(-110,-560)→(100,-60)` / 빙호 `(100,-42)` | — | 빙하 폭 15 · 빙호 rx26×rz20 · 얼음 y=90 · 메인 도로가 빙하를 가로지르는 구간은 도로 포장으로 연결 |
| 화산 분화구 / 용암 강 | `(480, 180)` r21 / `(480,180)→(430,538)` | `(3480, -470)` | 분화구 용암면 y=86 · 용암 강 y 86→64 · 폭 13 · 사냥터 9 서쪽 여유 확보를 위해 자연 경로에서 동쪽으로 살짝 이동 |
| 열수 온천 3곳 | `(-160,-440,r8.5)` · `(-110,-425,r6.5)` · `(-125,-480,r6)` | — | 수면 y=88 · 열수석 테두리 · 중앙 캠프파이어(김) |
| 잿불 제단 | `(360, 250)` | `(3360, -400)` | y=82 · `altar_of_fire` · 화로 기둥 4 · 영혼 랜턴 |
| **잿불 대장간 폐허 부두** | `(569, 461)` · 아치 `(569, 469)` | **`(3569, -189)`** · 아치 `(3569, -181)` | y=80 · 잔교 shore `(569,479)`=world `(3569,-171)` → **pierEnd `(569,514)`=world `(3569,-136)`** · 3단계 산호 도시 뱃길용(현재 텔레포트 없음) |
| 심연 성채 · 옥좌 (보스 성소 ① · Lv.38) | `(740, -280)` | `(3740, -930)` | y=106 · 고원 r84(딥슬레이트 체커) · 외벽 r17 · 첨탑 6(반 62 · 높이 29) · 내부 기둥 8 · 옥좌 |
| 빛의 다리 | `(756, -280)→(900, -275)` | `(3756,-930)→(3900,-925)` | y 106→114 · 폭 7.2 · 진주빛 개구리불 · 난간 · 등불 기둥 · 매달린 수정 |
| 부유 제단 (대보스 성소 ② · Lv.40) | `(920, -275)` | `(3920, -925)` | 상판 y=114 r20 · 제단 `altar_of_void` y=118 · 4기둥 · 역피라미드 암반 · 부유 암석 4 |

### 사냥터 포켓 11곳 (평탄 전투 마당 · 내부 장애물 0 · 도로 바로 연결)

| # | 이름 | 구역 | 권장 Lv | local | world | 마당 y | 연결 도로 |
|---|---|---|---|---|---|---|---|
| 1 | 붉은 협곡 | 5 붉은 사막 | 21~23 | `(-640, 310)` | `(2360, -340)` | 69 | spur1 |
| 2 | 오아시스 | 5 | 22~24 | `(-468, 16)` | `(2532, -634)` | 70 | spur2 (+ 사구 신전 길) |
| 3 | 고대 사구 | 5 | 24~25 | `(-340, 240)` | `(2660, -410)` | 72 | spur3 |
| 4 | 빙결 계곡 | 6 얼어붙은 협곡 | 26~28 | `(-300, -230)` | `(2700, -880)` | 105 | spur4 |
| 5 | 열수 샘 | 6 | 27~29 | `(-130, -450)` | `(2870, -1100)` | 89 | spur5 |
| 6 | 서리 봉우리 | 6 | 29~30 | `(143, -291)` | `(3143, -941)` | 90 | main (대로가 지나감) |
| 7 | 재의 들판 | 7 잿빛 협곡 | 31~33 | `(240, 150)` | `(3240, -500)` | 80 | spur7 |
| 8 | 유황 분기공 | 7 | 32~34 | `(350, -30)` | `(3350, -680)` | 82 | spur8 |
| 9 | 용암 협곡 | 7 | 34~35 | `(420, 330)` | `(3420, -320)` | 82 | spur9 (잿불 제단 경유) |
| 10 | 잿빛 성벽 | 8 심연의 성채 | 36~38 | `(630, -170)` | `(3630, -820)` | 96 | main (대로가 지나감) |
| 11 | 무너진 회랑 | 8 | 36~38 | `(650, -430)` | `(3650, -1080)` | 96 | spur11 |

### 구역 · 도로 · 조경

- **구역 5~8** (`ZONES[5..8]`): 5 붉은 사막 Lv.21~25 · 6 얼어붙은 협곡 Lv.26~30 · 7 잿빛 협곡 Lv.31~35 · 8 심연의 성채 Lv.36~40. `RpgLevel_Shared_v1.js` `ZONE_LEVELS` · `RpgLevel_Server_v1.js` `zoneAt`/저장 구역 · `RRPG_ZoneBanner_Server_v1.js` 구역 배너가 모두 1~8구역을 받습니다.
- **구역 경계 자연 섞임**: 구역 필드 자체는 `island2_nat.py` 의 유기적 도메인 워핑(직선 컷 없음) 그대로이고, 경계마다 관문 3곳(① 바람 산맥 고개 · ② 현무암·잿불 능선 · ③ 흑요석 절벽 문)이 문 역할을 합니다.
- **도로 포장** (폭 9.2~9.6칸 · 중앙 강조 띠 + 양쪽 연석 + 어깨 1.5칸 flush · 길가 랜턴 24블록 간격):
  - 5 붉은 사막 — `biomesoplenty:orange_sandstone` 바닥 · `minecraft:smooth_red_sandstone` 중앙 띠 · `minecraft:red_sandstone` 연석 · 붉은 사암 벽 + 랜턴
  - 6 얼어붙은 협곡 — `minecraft:packed_ice` 바닥 · `minecraft:stone_bricks` 중앙 띠 · `minecraft:polished_andesite` 연석 · 석벽돌 벽 + 랜턴
  - 7 잿빛 협곡 — `minecraft:basalt` 바닥 · `minecraft:polished_blackstone_bricks` 중앙 띠 · `minecraft:blackstone` 연석 · 흑암 벽 + 영혼 랜턴
  - 8 심연의 성채 — `minecraft:deepslate_tiles` 바닥 · `cataclysm:obsidian_bricks` 중앙 띠 · `minecraft:polished_deepslate` 연석 · 흑요석 벽돌 벽 + `cataclysm:void_lantern_block`
- **구역 내부 디자인**: 5 = 테라코타 지층 메사(10곳) · 사구 물결 · 건천(와디) · 오아시스 야자수·선인장·붉은 사암 바위 / 6 = 빙하·빙호·열수 온천·눈 덮인 전나무 230+소나무 60·얼음 뾰족 돌기·서리 감옥 폐허 / 7 = 화산 분화구 용암 호수·용암 강·유황 결정·잿불 고사목·잿불 제단·잿불 대장간 폐허 부두 / 8 = 딥슬레이트 체커 고원·자수정/장미석영 결정 군락·보랏빛 균열·심연 성채·옥좌·빛의 다리·부유 제단.
- **산개·식물**: 구역별 `SCATTER_ENTRIES` 11종 목표 966(실제 937) · `PLANT_ENTRIES` 14종 1,550 — 도로 여유(4.0~8.5)+포켓+3+랜드마크+특수 지형(용암·빙하·물·온천) 제외, 결정적 LCG.
- **몹 연동**: `RRPG_MobSpawner_Server_v1.js` 등 격리·몹 코드는 무변경. 현재 5~8구역은 설정된 스포너가 없어 자연 스폰이 없고, 추후 몹 확정 시 같은 `starterZoneOf`(5~8 반환)·POI 태그로 연결할 수 있습니다.

### 파일

| 파일 | 내용 |
|---|---|
| `kubejs/startup_scripts/RRPG_Island2_Shared_v1.js` (신규) | `global.RRPGIsland2` — 640×430 데이터 팩(zone/hgt/coast) · 도로 13 · 포켓 11 · 관문 3 · 랜드마크 · 용암/빙하/빙호/오아시스/온천 · 특수 지형 판정 `specialAt` · 높이 `heightAt`/`terrainFloat`(도로 어깨 1.5칸) · 지도 투영 `worldToTex`/`texToWorld` · POI 원본 15 |
| `kubejs/server_scripts/RRPG_Island2_Server_v1.js` (신규) | 독립 분할 생성기 v1 (`rrpg_built_i2_v1`) — init→forceload→(clear)→terrain→tasks 13→scatter→plants→finish(검증 110항목) · 부두 아치 상호 텔레포트 · 시작 부두 아치 `ensureStarterArch` · `/RRPG2재생성`·`/rrpg2재생성`(OP) · `W.srv.isIsland2Built/ensureIsland2/island2Progress/island2Checks` |
| `kubejs/assets/kubejs/textures/gui/rrpg_map/island2_map.png` (+ `.mcmeta`) (신규) | 잿빛 왕관 1024² 지도 텍스처 (2.0117블록/px · local x `-1050..1010`, z `-1110..950`) — 해안 발광·구역 경계·도로 13·포켓 11 링·관문 아치·랜드마크 글리프·구역/관문/장소 라벨 |
| `kubejs/startup_scripts/RRPG_World_Shared_v1.js` | `ZONES[5..8]` · 2번째 섬 RAW/CONTINENT(`crown`) · POI 15 확장(섬별 지도 투영) · `getI2`/`mapOf`/`island2LandAt`/`insideIsland2`/`islandHeightAt` · `starterZoneOf`/`starterHeightAt`/`islandAt`/`nearestIsland`/`insideIsland`/`terrainHeight`/`inSafeZone`(모래 관문)·`parseUnlocked`(island2) 확장 |
| `kubejs/client_scripts/RRPG_Map_Client_v1.js` | `map2` 텍스처 · `ZONE_RINGS` 5~8 · 머리띠 `⇄ 시작의 섬/잿빛 왕관` 전환 · 현재 섬(`st.cur`) 자동 추적 · 섬별 마커/호버/구역 판정/플레이어 핀/길 안내 · 구역 칩 8개(간격 축소) |
| `kubejs/startup_scripts/RpgLevel_Shared_v1.js` · `server_scripts/RpgLevel_Server_v1.js` | `ZONE_LEVELS` 5:21~25 · 6:26~30 · 7:31~35 · 8:36~40 · `zoneAt`/저장 구역 1~8 + `insideIsland2` |
| `kubejs/server_scripts/RRPG_ZoneBanner_Server_v1.js` | 구역 배너 5~8 + `insideIsland2` |
| `kubejs/server_scripts/RRPG_Portal_Server_v1.js` | `cur` = 섬 id · `built` CSV 다중 섬 · `islandBuilt`/`ensureIslandBuilt`(섬별 생성 대기) · `poiDestY` = `W.islandHeightAt(poi.island,…)` · `poiArgId` 다중 섬 |
| `kubejs/server_scripts/RRPG_Continent_Server_v1.js` | `isIslandBuilt`/`ensureIsland`/`buildIsland`/`islandHeightAt` island2 지원 (`SRV.isIsland2Built/ensureIsland2`) |

### QA (2026-12-28)

- `audit_qa/run_all.py` (KJ_PACK=repo/pack/kubejs) — **9/9 ALL PASS** (Rhino 파스 · 재선언 · 블록 스코프 · 린트 · 이벤트 · ID · 채널 · 클라/서버 로드 스모크).
- **자체 생성 QA** (QuickJS `rrpg_qa/mocks.js` 로 `RRPG_Island2_Server_v1.js` 분할 생성 목 완주) — 1틱(테스트 모드) · **5,458,454블록** · 배치 오류 0 · **완료 검증 110/110** · 산개 937 · 식물 1,550 · 작업 13개 · `rrpg_built_i2_v1='1'`.
  - 도로 연속성: 13노선 4,142표본 **끊김 0** (경사 ≤0.17 · 폭 9.2~9.6)
  - 사냥터 11곳: 중심 반경 95% 24방위×3거리 표본 — 지면 존재 · y+1/y+2 공기(장애물 0) **전부 통과**
  - 표지판 블록 0 · 삼두 드래곤 문자열 0 · 육지 연결 성분 **1개**(부속 섬 0) · 시작 섬과 간격 **1,528블록**
  - 부두 아치 상호 텔레포트: 모래 관문 `(2094,77,-481)` → 시작 부두 `(551.5,66,104.5)` · 시작 부두 아치 `(543,71,104)` → 모래 관문 `(2102.5,70,-480.5)` 명령 확인 · 시작 섬 영역 침범 블록 0(부두 아치 24블록만)
- **통합 QA** (`RRPG_Server`·`RRPG_Portal`·`RRPG_Continent`·`RRPG_ZoneBanner`·`RpgLevel`·`MobSpawner` 함께 로드·틱) — 오류 0 · `RRPG_SERVER` 잡 미기동(이미 생성됨) · `isIslandBuilt('island2')=true` · 구역 5·6·7·8 반환 · 보스 1·2·모래 관문 워프 도착 칸 비어 있음.
- **지도 클라 QA** (22검사) — 시작↔잿빛 왕관 전환 `⇄` · `island2_map.png` blit · 마커 15/28 · 칩 8개 · 구역 6·8 호버 · 바다 -1 · `island2:sandgate` 호버/팝업 · 다른 섬일 때 플레이어 핀 숨김 · `cur` 변화 자동 추적.
- **미검증**: 실제 마인크래프트 클라/서버 인게임 실행(블록 상태 문자열 `lantern[hanging=true]`·wall 연결·BOP/Cataclysm 렌더, 546만 블록 실서버 분할 속도), `/RRPG2재생성` 강제 `fill air` 경로(목 미실행), 5~8구역 몹/드롭 스포너 연동(의도적 미연결). 보스 성소 ①·②는 현재 장식용(보스 추후 확정).

---

## 🪸 3번째 섬 「침몰한 산호 도시」 (Lv.41~60 · 9~12구역) — 2026-12-28

**자연 실루엣 월드맵 v2**(`worldmap_v2_natural_work/island3_nat.py`)의 3번째 섬을 `kubejs:rrpg` 차원에 구현했습니다. 시작의 섬(`rrpg_built_v13`)·잿빛 왕관(`rrpg_built_i2_v1`)과 완전히 분리된 데이터·생성기·표식 키(`rrpg_built_i3_v1`)를 씁니다. 새 모드 0개 — 기존 Biomes O' Plenty · Cataclysm · 바닐라 블록만 사용하며, 표지판(`*sign`) 0기 · 부속 섬 0개(육지 1덩어리)입니다.

- **배치·간격**: world 중심 `(2300, 1800)` (local 중심 0,0 + OX/OZ). 육지 local x `-829..829`, z `-477..504` → world x `1473..3129`, z `1325..2303`. 잿빛 왕관(z 최대 624)과 남쪽 간격 **1,430블록**. 자연 실루엣의 작은 내륙 호소(LAKE)는 10~12구역 땅으로 메워 구멍·부속 섬을 없앴고, 작은 3·4번째 연결 성분(19칸·12칸)은 pack 육지에서 제거했습니다(최종 연결 성분 1개). 높이는 자연 모델 +8 상향(LIFT 8 · 해수면 64 위)이며 9구역 ≈76 · 10구역 ≈72 · 11구역 해구 바닥 42~65 · 12구역 ≈69, `hgt` 인코딩 기준은 40(0.25칸 단위).

### 구역 · 랜드마크

| 구역 | 레벨 | 성격 | 랜드마크 |
|---|---|---|---|
| 9 에메랄드 산호초 | Lv.41~45 | 흰모래·밝은 사암·프리즈마린·에메랄드 해초 지대 | 산호 부두(광장 r15 · 도착 아치 · 43칸 잔교 `palm_planks`/`oak_planks`) · 유리 아치 진입로 3개 · 산호초 석호 `(-520,330)` r30 · 물웅덩이 6곳 · 초록 산호 제단(정예5) |
| 10 진주만 폐허 | Lv.46~50 | 가라앉은 도시 타일 광장 4곳 · 흰모래·백사암 | 유리 돔 쉼터 2곳(`(-178,61)` · `(-117,258)` r8) · 진주 궁전 폐허(정예10 · 12열주 회랑 r24.5 · 아치 들보) · 기포 샘 2곳(`(-26,219)` · `(-235,14)` r5 · soul_sand 기포 기둥) |
| 11 해구 균열 | Lv.51~55 | 깊은 남색 해구 협곡(TRENCH_PTS 97점) · 스컬크·공허석·자수정·장미석영·발광 균열선 | 해구 관문교 · 수정 다리 · 등불 다리 (메인 도로가 해구를 건너는 3구간 · 교각·난간·매단 등불/수정) · 산호 골렘 둥지(정예16) |
| 12 아틀란티스 신전 | Lv.56~60 | 아쿠아마린 해석·석영·장미석영 대지 | 대성소·레비아탄 제단 `(560,-20)` r52 — 원형 수조(5.5<r≤15, 수면 73) + 중앙 제단 섬 + 내부 열주 8 + 외곽 열주 16·고리 들보, `cataclysm:altar_of_abyss` · 원형 아레나·스킬라 제단 `(720,-90)` r30 — 원형 외벽(h6, 출입구+붕괴 틈 3), `cataclysm:altar_of_amethyst` · 외성 회랑(정예) · 산호 정원 |

- **도로 8노선(약 2,573블록 · 폭 9.2~9.6칸 · 경사 ≤0.16)**: `main` 침몰 대로 1,959(산호 부두 → 물빛 관문 → 해구 관문 → 신전 외문 → 대성소 서쪽 입구) · `temple_arena` 95 · 지선 6(`spur4` 18 · `spur7` 20 · `spur19` 115 · `spur20` 224 · `spur5` 66 · `spur10` 78). 도로 포장(연석 포함):
  - 9 에메랄드 산호초 — `biomesoplenty:white_sand` + `minecraft:smooth_sandstone` 중앙 띠 + `minecraft:prismarine_bricks` 강조/연석
  - 10 진주만 폐허 — `cataclysm:azure_seastone_tiles` + `minecraft:quartz_block`/`smooth_quartz` 중앙 띠 + `cataclysm:polished_azure_seastone` 연석
  - 11 해구 균열 — `minecraft:deepslate_tiles` + `cataclysm:void_stone` 중앙 띠 + `cataclysm:obsidian_bricks` 연석
  - 12 아틀란티스 신전 — `cataclysm:azure_seastone_bricks` + `biomesoplenty:rose_quartz_block`/`minecraft:quartz_block` 중앙 띠 + `cataclysm:chiseled_azure_seastone` 연석
- **관문 3곳**(아치 기둥 높이 9 · 키스톤 y+10): ① 물빛 관문 `(-253, 43)` y74 — 백사암·프리즈마린·해랜턴 / ② 해구 관문 `(111, -39)` y64 — 해석·딥슬레이트·공허 랜턴(해구 관문교 위, 해구 바닥까지 교각) / ③ 신전 외문 `(437, -75)` y69 — 해석·석영·장미석영.
- **전투 마당 11곳**(평탄 · 내부 장애물/식생 0 · 도로 바로 연결): 사냥터 8 — P3 조개밭 여울(41~42 · main) · P4 산호 기둥 숲(43~44 · spur4) · P7 가라앉은 광장(46~47 · spur7) · P9 진주 기둥 거리(47~49 · main) · P13 균열 어귀(51~52 · main) · P15 심해 정찰로(52~54 · main) · P19 외성 회랑(56~57 · spur19) · P20 산호 정원(57~59 · spur20). 정예 마당 3 — E5 초록 산호 제단(45 · spur5) · E10 진주 궁전 폐허(50 · spur10) · E16 산호 골렘 둥지(55 · main). 정예 마당 3곳은 구역별 문양 바닥 포석을 깔았습니다.
- **POI 14곳**: `island3:coralharbor`(산호 부두 · Lv.41~45 · 안전구역 r24) · `island3:hunt3/4/7/9/13/15/19/20` · `island3:hunt5/10/16`(정예 마당) · `island3:boss1`(대성소·레비아탄 제단 · Lv.58 · 입구 `(512,-37)`) · `island3:boss2`(원형 아레나·스킬라 제단 · Lv.60 · 입구 `(692,-84)`).
- **구역 내부 디자인**: 9 = 산호 군락(바닐라 산호 블록·팬·sea_pickle) 240 · 야자수 70 · 산호 바위 80(발광 이끼) · 조개 껍데기 45 · 물웅덩이 6 · 석호 · 해변 식물 / 10 = 해석 기둥 유적 120 · 진주 바위 75 · 장미석영 결정 60 · 유리 돔 2 · 기포 샘 2 · 도시 타일 광장 4 / 11 = 자수정·장미석영 결정 95 · 공허 가시 70(obsidian/void_crystal) · 흑요석 유적 36(공허 랜턴) · 발광 균열선 · 스컬크 / 12 = 산호 정원 55(야자+산호) · 장미석영 70 · 해석 유적 55 · 대성소·아레나.
- **산개·식물**: `SCATTER_ENTRIES` 13종 목표 1,071(실제 1,071) · `PLANT_ENTRIES` 16종 1,500 — 도로 여유(4.0~8.0)+포켓+3+랜드마크+특수 지형 제외, 결정적 LCG.
- **부두 아치 상호 텔레포트**: 산호 부두 아치 `(1524, 84, 1917)` (`minecraft:chiseled_stone_bricks`) ↔ 잿빛 왕관 잿불 대장간 폐허 부두 아치 `(3569, 88, -181)` (`cataclysm:chiseled_obsidian_bricks`). 3번째 섬 서버가 두 블록 종류의 `BlockEvents.rightClicked` 를 등록해 양방향 처리합니다(잿빛 왕관 스크립트는 무변경). 산호 부두 아치 → 잿빛 왕관 잔교 `(3569.5, 81, -157.5)` · 잿불 대장간 폐허 부두 아치 → 산호 부두 `(1530.5, 77, 1917.5)` yaw -90. 각 섬 완료 표식이 없으면 안내 문구만 띄웁니다.

### 파일

| 파일 | 내용 |
|---|---|
| `kubejs/startup_scripts/RRPG_Island3_Shared_v1.js` (신규) | `global.RRPGIsland3` — 660×410 데이터 팩(zone/hgt/coast · hBase 40) · 도로 8 · 전투 마당 11 · 관문 3 · 랜드마크(부두·석호·물웅덩이·대성소·아레나·돔·기포 샘·다리 3·해구 97점) · 특수 지형 `specialAt`(대성소 수조·석호·물웅덩이·기포 샘) · `inHarbor`/`inPocket`/`inLandmark`/`roadQuery` · `heightAt`/`terrainFloat`(도로 어깨 1.5칸 · 전투 마당 평탄) · 지도 투영 `worldToTex`/`texToWorld` · POI 원본 14 |
| `kubejs/server_scripts/RRPG_Island3_Server_v1.js` (신규) | 독립 분할 생성기 v1 (`rrpg_built_i3_v1`) — init→forceload→(clear)→terrain→tasks 13→scatter→plants→finish(검증 76항목) · 부두 아치 상호 텔레포트 · `/RRPG3재생성`·`/rrpg3재생성`(OP) · 잿빛 왕관 완성 후 자동 시작(2초 폴링) · `W.srv.isIsland3Built/ensureIsland3/island3Progress/island3Checks/island3Start` |
| `kubejs/assets/kubejs/textures/gui/rrpg_map/island3_map.png` (+ `.mcmeta`) (신규) | 침몰한 산호 도시 1024² 지도 텍스처 (0.5565블록/px · local x `-920..920`, z `-905..935` = world `1380..3220`, `895..2735`) — 해안 발광·구역 경계·도로 8(구역별 색)·다리 3·석호/물웅덩이/기포 샘/유리 돔·전투 마당 11 링·관문 아치·랜드마크 글리프·구역/관문/장소 라벨 |
| `kubejs/startup_scripts/RRPG_World_Shared_v1.js` | `ZONES[9..12]` · 3번째 섬 RAW/CONTINENT(`coral`) · POI 14 확장(섬별 지도 투영) · `getI3`/`mapOf`/`island3LandAt`/`insideIsland3`/`islandHeightAt` · `starterZoneOf`/`starterHeightAt`/`islandAt`/`nearestIsland`/`insideIsland`/`terrainHeight`/`inSafeZone`(산호 부두)·`parseUnlocked`(island3) 확장 |
| `kubejs/client_scripts/RRPG_Map_Client_v1.js` | `map3` 텍스처 · `ZONE_RINGS` 9~12 · 머리띠 `⇄` 3섬 순환(시작의 섬 → 잿빛 왕관 → 침몰한 산호 도시) · 현재 섬(`st.cur`) 자동 추적 · 섬별 마커/호버/구역 판정/플레이어 핀 · 구역 칩 12개(1~12 압축 숫자 칩 — 툴팁은 전체 구역명) |
| `kubejs/startup_scripts/RpgLevel_Shared_v1.js` · `server_scripts/RpgLevel_Server_v1.js` | `ZONE_LEVELS` 9:41~45 · 10:46~50 · 11:51~55 · 12:56~60 · `zoneAt`/저장 구역 1~12 + `insideIsland3` |
| `kubejs/server_scripts/RRPG_ZoneBanner_Server_v1.js` | 구역 배너 9~12 + `insideIsland3` |
| `kubejs/server_scripts/RRPG_Portal_Server_v1.js` | `islandBuilt` 섬3 대체 키(`rrpg_built_i3_v1`) · 생성 중 안내 문구에 「침몰한 산호 도시」 |
| `kubejs/server_scripts/RRPG_Continent_Server_v1.js` | `isIslandBuilt`/`ensureIsland`/`buildIsland` island3 지원 (`SRV.isIsland3Built/ensureIsland3`) |

### QA (2026-12-28)

- `audit_qa/run_all.py` (KJ_PACK=repo/pack/kubejs) — **9/9 ALL PASS** (Rhino 파스 · 재선언 · 블록 스코프 · 린트 · 이벤트 · ID · 채널 · 클라/서버 로드 스모크 131파일).
- **자체 생성 QA** (QuickJS `rrpg_qa/mocks.js` 로 `RRPG_Island3_Server_v1.js` 분할 생성 목 완주) — 1틱(테스트 모드) · **3,269,383블록**(주변 정리 제외 최종 잔존 3,253,711) · 배치 오류 0 · **완료 검증 76/76** · 산개 1,071 · 식물 1,500 · 작업 13개 · `rrpg_built_i3_v1='1'`.
  - 도로 연속성: 8노선 2,536표본 **끊김 0** (경사 ≤0.16 · 폭 9.2~9.6)
  - 전투 마당 11곳: 중심 반경 95% 24방위×3거리 표본 — 지면 존재 · y+1/y+2 공기(장애물 0) **전부 통과**
  - 표지판 블록 0 · 육지 연결 성분 **1개**(부속 섬 0) · 잿빛 왕관과 간격 **1,430블록** · 전투 마당 내부 이물 0
  - 부두 아치 상호 텔레포트: 산호 부두 아치 `(1524,84,1917)` → `tp QA_Tester 3569.5 81 -157.5 0 0` · 잿불 대장간 폐허 부두 아치 `(3569,88,-181)` → `tp QA_Tester 1530.5 77 1917.5 -90 0` 명령 확인 · 도착 칸 공기 · 시작 섬 아치 자리에서 island3 핸들러 무반응
- **통합 QA** (`RRPG_Island2_Server`·`RRPG_Island3_Server`·`RRPG_Portal`·`RRPG_Continent`·`RRPG_ZoneBanner`·`RpgLevel` 함께 로드) — 오류 0 · `ISLANDS` 3섬(28/15/14 POI · 총 57) · `ZONES` 0~12(13개) · `starterZoneOf` 12구역 전부 반환 · `islandAt` 3섬 판정 · `mapOf('island3')` 투영 · `islandHeightAt('island3')` · `inSafeZone` 산호 부두 · `RpgLevel.ZONE_LEVELS`/`zoneRange` 9~12 · `ZoneBanner.zoneAt` 9~12/바다 -1 · Island3 배치 블록 전부 자기 FL 영역 안(다른 섬·시작 섬 침범 0) · 완료 표식 보존.
- **지도 클라 QA** (30검사) — 3섬 `⇄` 순환(시작의 섬→잿빛 왕관→침몰한 산호 도시→시작의 섬) · `island3_map.png` blit · 마커 14/15/28 · 구역 칩 12개(배율 칩과 비겹침) · 9·10·11·12구역 호버(마커 없는 지점) · 9·12구역 경계 링 표시/타 섬 링 숨김 · 바다 -1 · `island3:coralharbor` 호버/라벨/팝업 · `cur=island3` 자동 추적 · 다른 섬일 때 플레이어 핀 숨김.
- **미검증**: 실제 마인크래프트 클라/서버 인게임 실행(블록 상태 문자열 `[waterlogged=…]`·wall 연결·BOP/Cataclysm 렌더, 326만 블록 실서버 분할 속도·강제 `fill air` 경로), 9~12구역 몹/드롭 스포너 연동(의도적 미연결 — `RRPG_MobSpawner_Server_v1.js` 무변경), 보스 제단 2곳은 현재 장식용(보스 추후 확정), `island3_map.png` 인게임 지도 스크린샷.
