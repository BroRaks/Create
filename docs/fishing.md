# 🎣 커스텀 낚시 (2026-12-28 전면 개편)

`Fishing_Shared_v1.js`(startup) · `Fishing_Server_v1.js`(server) · `Fishing_Client_v1.js`(client) · `raks_mobs`(조건: 낚싯대 아이템 · 3D 물고기 · 찌/바늘 렌더) 로 구성된 53종 커스텀 낚시의 표·규칙·비용·QA 기록.

> startup 파일(`Fishing_Shared_v1.js`)이 바뀌면 게임을 **재시작**해야 적용된다.

---

## 1) 미끼 5종 (2026-12-28)

일반·고급 등급 확률 상향은 0 — 각 미끼는 서로 다른 등급/대어 축을 올린다(등급 가중은 `common → uncommon → rare → legendary → mythic` 순서, 곱연산).

| # | ID | 이름 | 가격 | 스택 | 입질 bite | 박스 box | 충전 charge | 감쇠 decay | 등급 가중 (일/고/희/전/신) | 대어·월척 sizeBias |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | `bait_worm` | 지렁이 미끼 | 500원 | 64 | ×0.82 | ×1.06 | ×1.12 | ×1.00 | 0.95 / 0.98 / 1.02 / 1.00 / 1.00 | ×1.00 |
| T2 | `bait_meal` | 대어 어분 떡밥 | 800원 | 64 | ×0.92 | ×1.10 | ×1.08 | ×0.90 | 0.70 / 0.86 / 1.45 / 1.25 / 0.95 | ×0.42 |
| T3 | `bait_shrimp` | 새우 미끼 | 1,000원 | 64 | ×0.86 | ×1.14 | ×1.08 | ×1.00 | 0.55 / 0.82 / 4.20 / 1.00 / 0.80 | ×1.00 |
| T4 | `bait_golden` | 황금 떡밥 | 2,600원 | 32 | ×0.80 | ×1.18 | ×1.10 | ×0.86 | 0.28 / 0.52 / 1.25 / 5.00 / 1.60 | ×0.75 |
| T5 | `bait_dragon` | 용왕의 떡밥 | 7,000원 | 16 | ×0.78 | ×1.35 | ×1.15 | ×0.80 | 0.22 / 0.38 / 1.00 / 2.30 / 12.00 | ×0.55 |

- 아이콘: `assets/kubejs/textures/item/bait_{worm,meal,shrimp,golden,dragon}.png` (32×32 RGBA, 도트), 모델 `bait_{worm,meal,shrimp,golden,dragon}.json`.
- **미끼 소모 규칙 (C-1 · C-2)** — 입질 순간 1개를 쓰고 **포획 성공 확정(`finishSuccess`) 시에만 1개 차감**. 실패·도망·취소·시간초과 시 미끼 유지.
- **미끼 선택 우선순위 (C-1)**: ① [낚싯대 커스텀 › 미끼] 탭에서 장착한 미끼(`PersistentData.fishing_equip_v1 {"bait":"..."}`)가 보조손/인벤에 있으면 그 미끼 → ② 없으면 보조손의 미끼 → ③ 없으면 미끼 없음. **인벤토리에서 최고 티어 미끼를 몰래 자동 소모하지 않는다**(`findBaitSlot` · `RaksFishingRodItem.bestBaitBiteMult` 같은 규칙).
- `modsOf`에 미끼 `decayMult` 반영, 미끼 툴팁(`baitTooltipLines`)에 감쇠 감소·"성공 시에만 소모" 안내 표시.

---

## 2) 낚싯대 Lv.1~10 (기존 5종 아이템 재사용 · `custom_data.fish_rod_lv`)

- 아이템: Lv.1~2 `kubejs:rod_wood` · 3~4 `rod_bamboo` · 5~6 `rod_bronze` · 7~8 `rod_deepsea` · 9~10 `rod_dragon` (Lv.10 `용왕 낚싯대 ★각성`).
- 기존 보유 낚싯대(`fish_rod_lv` 데이터 없음) 자동 승계: wood=1 · bamboo=3 · bronze=5 · deepsea=7 · dragon=9.
- 성능(표 B · v2 시안 그대로):

| Lv | 아이템 | 이름 | boxMult | chargeMult | decayMult | biteMult |
|---|---|---|---|---|---|---|
| 1 | rod_wood | 나무 낚싯대 | 1.00 | 1.00 | 1.03 | 1.00 |
| 2 | rod_wood | 나무 낚싯대 +1 | 1.12 | 1.01 | 1.025 | 0.965 |
| 3 | rod_bamboo | 대나무 낚싯대 | 1.30 | 1.02 | 1.02 | 0.93 |
| 4 | rod_bamboo | 대나무 낚싯대 +1 | 1.40 | 1.03 | 1.015 | 0.895 |
| 5 | rod_bronze | 청동 낚싯대 | 1.50 | 1.04 | 1.01 | 0.86 |
| 6 | rod_bronze | 청동 낚싯대 +1 | 1.60 | 1.05 | 1.005 | 0.825 |
| 7 | rod_deepsea | 심해 낚싯대 | 1.70 | 1.06 | 1.00 | 0.79 |
| 8 | rod_deepsea | 심해 낚싯대 +1 | 1.85 | 1.10 | 0.95 | 0.755 |
| 9 | rod_dragon | 용왕 낚싯대 | 2.00 | 1.14 | 0.90 | 0.72 |
| 10 | rod_dragon | 용왕 낚싯대 ★각성 | 2.30 | 1.20 | 0.84 | 0.66 |

### 강화 규칙 (돈만 · 성공/유지)

- **소모 재화: 원(돈)만.** 강화석·보호석·촉매·행운 보석 등 보조 재화 없음(UI 표시도 없음).
- **결과: `성공` 또는 `유지` 둘뿐.** 실패(유지) 시 레벨·아이템·이름 그대로, 하락 0% · 파괴 0% · 2회 클릭 확인 없음.
- Lv.1 나무 낚싯대만 상점에서 5,000원에 직접 구매(중복 보유 시 차단). Lv.2~10은 상점에서 못 산다. 구버전 패킷 `fishing:shop_upgrade`는 강화 탭 안내 메시지만 보낸다(호환).
- 강화 대상: ① 주손의 커스텀 낚싯대 ② 보조손 ③ 보유 중 가장 높은 레벨.
- 레이트리밋 250ms · 실패·교체 실패 시 비용 환불.

| 강화 | 성공률 | 유지율 | 1회 비용 | 성공까지 기대 시도 | 기대 소모 비용 | 기대 누적 비용(Lv.1 구매 5,000원 포함) |
|---|---|---|---|---|---|---|
| Lv.1 → 2 | 95% | 5% | 8,000원 | 1.05회 | 8,421원 | 13,421원 |
| Lv.2 → 3 | 90% | 10% | 15,000원 | 1.11회 | 16,667원 | 30,088원 |
| Lv.3 → 4 | 85% | 15% | 27,000원 | 1.18회 | 31,765원 | 61,852원 |
| Lv.4 → 5 | 80% | 20% | 40,000원 | 1.25회 | 50,000원 | 111,852원 |
| Lv.5 → 6 | 72% | 28% | 56,000원 | 1.39회 | 77,778원 | 189,630원 |
| Lv.6 → 7 | 65% | 35% | 73,000원 | 1.54회 | 112,308원 | 301,938원 |
| Lv.7 → 8 | 55% | 45% | 95,000원 | 1.82회 | 172,727원 | 474,665원 |
| Lv.8 → 9 | 48% | 52% | 123,000원 | 2.08회 | 256,250원 | 730,915원 |
| Lv.9 → 10 | 40% | 60% | 160,000원 | 2.50회 | 400,000원 | 1,130,915원 |

- 비용 산정: 기존 돈 + 강화석 환산가(2,500원)를 500원 단위로 정리. 운이 나쁘면 더 들지만 하락·파괴가 없어 **최악의 경우에도 "매 시도 비용 × 시도 횟수"가 전부**이고, 기대값은 Lv.5 약 11.2만 · Lv.7 약 30.2만 · Lv.9 약 73.1만 · Lv.10 약 113.1만 원(위 표, `cost / p` 합 + Lv.1 5,000원).
- 최대 레벨(Lv.10)에서는 강화 요청을 거부(비용 차감 없음).
- `RaksFishingRodItem.lureSpeedTicks`: 낚싯대 Lv.1~10 `biteMult` × 찌 파츠 `biteMult` × 미끼 `biteMult`(장착 미끼 우선 → 보조손) 반영.

---

## 3) 현실적 4파츠 20종 (수집형 · `PersistentData.fishing_parts_v1 {owned, equip}`)

- 기본 파츠 4종은 무료(처음부터 보유·장착). 유료 16종은 1회 구매로 영구 보유, [낚싯대 커스텀] 탭에서 장착/교체.
- 효과는 전부 곱연산.

| 종류 | ID | 이름 | 가격 | 효과 |
|---|---|---|---|---|
| 찌 | `bobber_basic` | 기본 빨간 찌 | 무료 | 없음 |
| 찌 | `bobber_hole` | 구멍찌 | 40,000원 | 입질 대기 ×0.97 |
| 찌 | `bobber_bar` | 막대찌 | 90,000원 | 입질 대기 ×0.95 |
| 찌 | `bobber_led` | 형광 전자찌 | 160,000원 | 입질 대기 ×0.94 · 감쇠 ×0.98 |
| 찌 | `bobber_carbon` | 카본 토너먼트찌 | 300,000원 | 입질 대기 ×0.92 · 감쇠 ×0.97 |
| 릴 | `reel_wood` | 나무 감개 릴 | 무료 | 충전 ×1.02 |
| 릴 | `reel_aluminum` | 알루미늄 릴 | 50,000원 | 충전 ×1.05 · 박스 ×1.01 |
| 릴 | `reel_spinning` | 고속 스피닝 릴 | 120,000원 | 충전 ×1.09 |
| 릴 | `reel_baitcast` | 베이트캐스팅 릴 | 200,000원 | 충전 ×1.07 · 박스 ×1.03 · 감쇠 ×0.98 |
| 릴 | `reel_titanium` | 티타늄 토너먼트 릴 | 380,000원 | 충전 ×1.12 · 박스 ×1.04 · 감쇠 ×0.97 |
| 낚싯줄 | `line_nylon` | 기본 나일론줄 | 무료 | 없음 |
| 낚싯줄 | `line_mono` | 형광 모노줄 | 25,000원 | 감쇠 ×0.98 |
| 낚싯줄 | `line_pe` | 합사 PE라인 | 70,000원 | 감쇠 ×0.97 |
| 낚싯줄 | `line_fluoro` | 플루오로카본줄 | 140,000원 | 감쇠 ×0.96 · 줄 끊김 방지 1회 |
| 낚싯줄 | `line_titanium` | 티타늄 코팅줄 | 280,000원 | 감쇠 ×0.94 · 줄 끊김 방지 1회 |
| 바늘 | `hook_iron` | 기본 철 바늘 | 무료 | 없음 |
| 바늘 | `hook_barbed` | 미늘 바늘 | 35,000원 | 희귀 ×1.06 · 전설 ×1.03 |
| 바늘 | `hook_double` | 쌍바늘 | 80,000원 | 대어·월척 치우침 ×0.94 |
| 바늘 | `hook_carbon` | 탄소강 대어 훅 | 170,000원 | 희귀 ×1.04 · 전설 ×1.08 · 신화 ×1.10 |
| 바늘 | `hook_titanium` | 티타늄 마스터 훅 | 320,000원 | 희귀 ×1.05 · 전설 ×1.12 · 신화 ×1.18 · 치우침 ×0.92 |

### 합산식 (`modsOf(rod, bait, parts)`)

- 박스 = 낚싯대 × 릴 (× 미끼)
- 충전 = 낚싯대 × 릴 (× 미끼)
- 감쇠 = 낚싯대 × 찌 × 릴 × 낚싯줄 (× 미끼)
- 입질 = 낚싯대 × 찌 (× 미끼)
- 대어·월척 = 바늘 (× 미끼)
- 등급 가중 = 바늘 × 미끼
- 줄 끊김 방지 = 낚싯줄 `lineSave` (플루오로카본줄 · 티타늄 코팅줄 = 1회)
- 우측 **종합 스탯 카드**는 미끼를 제외한 장착 5종(낚싯대 + 찌 + 릴 + 낚싯줄 + 바늘) 합산값을 표시(미끼 효과는 사용 시 별도 적용).

### 줄 끊김 방지 1회

미니게임 진행도가 0에 닿는 순간, 라운드당 1회 진행도를 0.15로 구제하고 서버가 `fishing:minigame_feedback {kind:'linesave'}`를 보낸다 → 클라에 "줄 끊김 방지! 1회 구제" 표시. 두 번째로 0에 닿으면 그대로 실패.

---

## 4) UI (낚싯대 커스텀 탭 재구성)

- 상단 서브탭 6개: **`[강화] [찌] [릴] [낚싯줄] [바늘] [미끼]`** + 우측 **종합 스탯 카드**(장착 5종 + 박스 지수·충전 배율·감쇠 배율·입질 대기·대어·월척·줄 끊김 방지).
- `[강화]`: Lv.1~10 트랙(5구간 색: 나무/대나무/청동/심해/용왕) · 현재→다음 미리보기(다크 글라스) · 성능 비교(–→+) · 성공 확률 게이지(성공 초록 / 실패→유지 회색) · 소모 비용(원) · `강화하기` 버튼. 하단에 "① 원(돈)만 — 강화석·촉매 없음 ② 결과는 성공/유지뿐 / 실패하면 Lv.X 그대로 유지됩니다" 안내.
- `[찌][릴][낚싯줄][바늘]`: 5종 목록(아이콘 32×32 · 이름 · 효과 요약 · 가격) + `장착`/`장착 중`/`구매` 버튼.
- `[미끼]`: 5종 목록(보유 수 포함) + `장착`/`교체`/`장착 중` + 헤더의 `장착 해제`. (기존 상점 탭의 미끼 장착을 이 탭으로 이동)
- 상점 탭: 미끼 5행(1개/10개 버튼) + 낚싯대는 **Lv.1 나무 낚싯대 1줄** + "강화는 [낚싯대 커스텀 › 강화] 탭에서!" 안내 박스.
- 파츠 아이콘: `assets/kubejs/textures/gui/fishing_parts/<base>.png` (20장 32×32 RGBA, `sprites_v2.py` 생성).
- 클라는 `fishing:rod_state` 수신 시 장착 파츠를 `com.raks.mobs.client.fish.FishingRodTipPos.setLocalParts(bobber, hook, line)`에 전달 → 인월드 찌·바늘·줄 렌더에 사용.

---

## 5) 낚시 버그 수정 (2026-12-28)

| 코드 | 내용 |
|---|---|
| **C-1** | `findBaitSlot` 폴백을 **장착 미끼(`fishing_equip_v1`) → 보조손 미끼까지만** 허용(인벤 최고 티어 자동 소모 `for` 루프 제거). `RaksFishingRodItem.bestBaitBiteMult`도 같은 규칙(장착 미끼 우선 → 보조손). |
| **C-2** | 미끼를 `onFished`에서 차감하지 않고 세션에 `bait`만 보관 → **`finishSuccess` 확정 시** 재확인 후 1개 차감. 실패/취소/도망·시간초과 시 미끼 유지. |
| **C-3** | 클라 진행도 아크/표시는 `Math.min(59, floor(progress*60))`(최대 59/60 ≈ 0.985)에서 멈추고, 서버 성공 결과 패킷(`CH_RESULT`)이 오면 700ms 동안 60/60 골드 아크 마감 연출(`finishArc`). `onStatePacket`에서 `tErr`로 `sim.t`를 매 패킷 뒤로 끌어당기던 보정 제거(|서버 t − 로컬 t| > 0.6초일 때만 스냅). 서버 `onInputPacket`은 클라가 보낸 로컬 시각 `t`(ms)로 25ms 서브스텝 스냅샷(`hist` 80개)을 되감아 새 `hold`를 그 시점부터 재적용(`rewindAndApply`, 0~0.5초 클램프). `t` 키가 없는 패킷은 `contains('t')`로 판별해 기존 도착-시각 경로(새 hold 선반영 후 적분)로 처리. |
| **M-1** | `giveStack`이 `p.give()` 반환값에 의존하지 않고 `Inventory.add` 후 스택 수량 변동(0 여부)을 실측. 넣지 못하면 `global.Mail.srv.sendSystemMail` 우편 폴백(성공 시 `given=0` + 안내 메시지). `makeFishStack`은 `writeFishData` 실패 시 `null` 반환(지급 불가 안내). |
| **M-2** | `luckLevelOf`가 메인손 → 보조손의 커스텀 낚싯대 인챈트까지 읽는다. |
| **M-4** | 서버 `lastResults`에 마지막 결과를 3초 보관. 클라 타임아웃(상태 700ms 이상 끊김 / 제한시간+1.2초 초과) 시 `fishing:minigame_resync {sid}` 재요청(500ms 간격) → 서버가 진행 중이면 상태 재전송, 3초 내 결과가 있으면 결과 재전송. |
| **L-1** | 죽은 `left_water` 검사 제거, 이동 제한을 `FishingCore.FISHING.moveLimitCast`(24) 상수로 통일. |
| **L-3** | 상점·낚싯대 탭 5행 레이아웃 넘침 수정(미끼 5행 39px 간격 · 낚싯대 Lv.1 1행 + 안내 박스). |
| **L-4** | `TIER_PCT` 라벨을 실제 시뮬레이션 값으로 정확화: 대어 '상위 약 4%' · 월척 '상위 약 2%'. |

---

## 6) 3D · `raks_mobs` 변경 (jar 재빌드)

- **낚싯대 모델 10개 정리**(`assets/kubejs/models/item/rod_<key>[_cast].json`): 떠 보이는 가짜 캐스트 장식 큐브 제거(`cast_line`, `cast_drop`, `bobber`, `bobber_orb`, `fx_bobber_orb`, `hang_line`, `hook_*`, `lure_arm1/2`, `lure_orb`, `fx_lure_orb_f/b` — 정상 52→48, 캐스트 54→49 등). `rod_<key>`와 `rod_<key>_cast`의 `display`를 동일하게 통일.
- **1인칭 낚싯줄 시작점 = 실제 모델 팁**: `FishingHookRendererMixin`이 `FishingHookRenderer.getPlayerHandPos(Player, float, float)` RETURN에서 `FishingRodTipPos.firstPersonTipOrNull`을 돌려주면 값으로 대체. `FishingRodTipPos`는 1.21.1 공식 jar 바이트코드와 같은 변환으로 모델 팁 좌표(`rod_*.json` 10개 최상단 팁 꼭짓점, 16px 단위)를 1인칭 손 행렬(arm offset + `firstperson_righthand/lefthand` ItemTransform) → 카메라 회전(`Camera.rotation()`, view→world) → 월드 좌표로 계산한다. 바닐라의 `Items.FISHING_ROD` 손 선택 버그(커스텀 낚싯대는 별도 아이템 인스턴스)도 함께 해결.
- **인월드 찌·바늘·줄 렌더**(`FishingHookKitRenderer` — `EntityType.FISHING_BOBBER` 렌더러 등록): 찌는 카메라 빌보드(0.5배)에 장착 찌 아이콘(`textures/entity/bobber_*.png`, 형광 전자찌는 풀밝기), 바늘은 찌 아래 0.30블록(0.25배, `hook_*.png`), 줄은 바닐라와 같은 포물선 사그라짐 16분절 `lineStrip`에 줄 파츠 색(나일론/모노 형광/PE 초록/플루오로/티타늄). 내 찌·바늘·줄은 `rod_state`로 받은 장착 파츠, 다른 플레이어는 기본 외형.
- **`RaksFishingRodItem.java`**: 미끼 5종 `baitMult`(worm 0.82 · meal 0.92 · shrimp 0.86 · golden 0.80 · dragon 0.78), `rodLevelOf`(custom_data `fish_rod_lv` 우선 · legacy 승계), `lureSpeedTicks` = 기본(5200~11200ms 평균) × 낚싯대 bite × 찌 bite × 미끼 bite(장착 미끼 우선 → 보조손, `getPersistentData`는 컴파일 클래스패스에 패치가 없어 리플렉션) × 비 0.88. 내구도 무제한 유지.
- **물고기 3D 불량 4종**:
  - `fish_swordfish`: 0.02px 장식 판 큐브 23개 제거(44→21 큐브), 음수 `uv_size` 21개 정규화(`uv=[u, v+h]`, `uv_size=[w, -h]`), 텍스처 반투명 프린지 제거(alpha ≥128 → 255, 그 밖 0).
  - `fish_shark` · `fish_catfish` · `fish_whale`: 투명 픽셀을 샘플하는 면(구멍 13/32/21개)의 UV를 같은 색 계열의 전부 불투명한 픽셀 영역으로 재매핑(면 크기 유지 · 평균색 최근접 + 공간 거리 가중 0.05).
  - `fish_betta`: box-uv가 텍스처 범위를 벗어나던 큐브 2개 보정(uv v=-1 → 0).
  - **53종 전수 감사**(`fishing_overhaul_work/qa/fish_uv_audit.py`): 53종(dict-uv 18 · box-uv 35) · 면 5,065개 · **불량 0건**. box-uv 35종의 완전 투명(숨김) quad 232 · 부분 투명(컷아웃) quad 824는 참고 수치(컷아웃 텍스처의 정상 동작).
- **대형어 표시 완화**: `FishItems.WORLD_MAX` 7.00 → 4.20블록, `Fish3DRenderer` 1인칭 거리 `clamp(0.95 + worldLen*0.62, 1.0, 5.2)`(기존 0.55/4.8) — 큰 물고기가 화면을 덮지 않게.
- jar: `mods-src/raks_mobs/build.py` 재빌드 → `pack/mods/raks_mobs-1.0.0.jar` 교체(클래스 63 · 리소스 326, 신규 클래스 `FishingRodTipPos` · `FishingHookKitRenderer` · `FishingHookRendererMixin`).

---

## 7) QA 결과 (2026-12-28 · 실제 Rhino 2101.2.7-build.85)

- `audit_qa/run_all.py`: **9/9 ALL PASS** (rhino parse 240 파일 0 err · redecl 0 · block-scope var 0 · lint fatal 0 · events 0 unknown · ids 0 missing · channels 0 real · load smoke client 130/0 · server 157/0). `Uint8Array` 금지 토큰 0건.
- `fishing_overhaul_work/qa/FishingRhinoHarness` (실제 `rhino-2101.2.7-build.85.jar` + `test_forge/mocks.js` + `mocks_server_ext.js` + `mocks_v3_ext.js` + Wallet/Shared/Server/Client):
  - `Fishing_Shared_v1.js` · `Fishing_Server_v1.js` · `Fishing_Client_v1.js` 로드 오류 0 · `console.error` 0.
  - `test_fishing_overhaul.js`: **653 체크 / 0 실패** — 미끼 5종 표·등록(신규 2종 stack 16/64) · 낚싯대 Lv.1~10 표·legacy 승계 · 강화 확률/비용/성공·유지 판정(하락·파괴·보조재화 없음) · Lv.1→10 사슬 강화(아이템·이름·custom_data·누적 597,000원) · Lv.10 차단 · 파츠 20종 가격/이름/효과 · modsOf 합산식(박스·충전·감쇠·입질·대어·등급가중·lineSave) · 상점 Lv.1만·미끼 구매·shop_upgrade 레거시 안내 · 파츠 구매/장착/중복·잔액부족 차단 · C-1(미장착 인벤 미끼 자동 소모 0, 장착 미끼 우선 → 보조손 폴백) · C-2(시작 시 미차감 · 실패 유지 · 성공 시 1개 소모) · C-3(t 되감기 보정 정상·clamp 안전·god 봇 승리) · M-1(인벤 41칸 가득 → 우편 폴백 items 1 · given=0) · M-4(resync 진행 중 state 재전송 · 3초 내 result 재전송 · 3초 후 미전송) · 줄 끊김 방지 1회(linesave 피드백 1회 후 실패 · 기본 줄 0회) · 클라 로드 상태 파싱·6 서브탭·종합 스탯 카드·성공 확률·비용·버튼 렌더·상점 5행·Lv.1 1행·강화 탭 안내 · 아크 59/60 캡·tErr 제거(0.35s 유지 / 0.8s 스냅)·finishArc·linesave 피드백·타임아웃 resync·sendHoldState `t`(ms)·서브탭/강화/파츠 클릭 패킷.
- 물고기 53종 UV/알파 감사: **불량 0건** (5,065면).
- `raks_mobs` jar 빌드 성공(63 클래스 · 326 리소스) · `pack/mods/raks_mobs-1.0.0.jar` 교체 확인.

### 실서버 인게임 미검증 항목

- `FishingHookRendererMixin` 주입·`FishingRodTipPos` 실제 화면 좌표(1인칭 팁 위치 보정값이 렌더와 손맛상 정확한지 — 모델 변환 계산은 1.21.1 jar 바이트코드와 일치 확인, 게임 화면 눈으로 최종 확인 필요).
- `FishingHookKitRenderer` 인월드 찌/바늘 스프라이트 크기·위치·발광(전자찌) 체감, 다른 플레이어 외형, 줄 색.
- `RaksFishingRodItem`의 `getPersistentData` 리플렉션 호출(서버 런타임에서 패치 메서드가 노출되는지 — 실제 모드 환경에서 미끼·찌·줄 보정이 입질 대기에 반영되는지).
- `FishingRodTipPos.setLocalParts` KubeJS→Java 정적 호출.
- 3D 물고기 4종(황새치·상어·메기·고래) 실제 외형과 대형어 화면 크기.
- 강화·파츠 잔액 차감/지갑 동기화, 실제 NBT `fish_rod_lv` 표시(툴팁 2줄), 새 낚싯대 아이콘·모델 로딩.
