# 🎣 커스텀 낚시 (2026-12-28 개편 · 낚싯대 10종 1:1 매핑)

`Fishing_Shared_v1.js`(startup) · `Fishing_Server_v1.js`(server) · `Fishing_Client_v1.js`(client) · `raks_mobs`(조건: 낚싯대 아이템 10종 · 3D 물고기 · 찌/바늘/줄 렌더) 로 구성된 53종 커스텀 낚시의 표·규칙·비용·QA 기록.

> startup 파일(`Fishing_Shared_v1.js`)이 바뀌면 게임을 **재시작**해야 적용된다.

---

## 0) 이번 개편 요약 (형락님 지적 반영)

- **낚싯대 10종 1:1 매핑** — 기존 5종(Lv.1~5) 그대로 + 신규 5종(Lv.6~10) 새 제작. `"아 기존 낚싯대는 5렙까지 둬야지"`, `"기존 5렙까지두고 새로운걸로 5개 더만들어서해야지"`.
- **강화 확률 하향** — `"낚싯대 강화확률 너무 쉬워"` → 80/70/60/50/35/25/18/12/8%.
- **파츠 가격 인상 + 1회 초기화·옛 가격 환불** — `"찌 릴 낚싯줄 바늘 비용좀 더올려"`, `"다음패치에 이것들 산사람있어도 적용안되게 초기화시켜"`, `"환불도 시킬수있어? 이전가격으로"`.
- **낚싯줄 V자 이어짐·팁 어긋남·찌/입질 위치 어긋남 수정** — `"낚싯대 던지면 다른사람이랑 줄이어지고 이상하게던짐"`, `"물에 떠있는 찌에 물고기가 무는게 아닌 이상한곳 물고"`.
- **형광 전자찌 불빛** — `"그리고 LED찌 불빛인나는데"`.
- **입질 대기 완화 · 미니게임 포획 속도 완화** — `"전체적으로 입질이 너무 빠르고"`, `"잡히는 시간도 너무 금방임"`.
- **완벽 포획 엄격화** — `"그리고 완벽은 1번도 박스안벗어나고 해야 완벽인거야"`.
- **용어 `박스` → `포획 범위`** — `"박스는또뭐야"`.
- **초록 포획 막대가 트랙 밖으로 이탈 수정** — `"박스안에 초록박스가 한번씩 벗어난다"`.
- **낚싯대 인챈트 차단** — `"인첸트는 못하게할껀데"` → `"그래"`.
- **황금·용왕 떡밥 확률 상향(행운 0 기준)** — 일반·고급 상향 0 유지.
- **미니게임 릴 감는 소리** — `"낚시 미니게임 당길때마다 낚싯줄 감는소리 낼수있어?"`.
- **전설·신화 커서 감도 완화** — `"신화 잡기에는 한번클릭에 너무많이움직여서 바를 따라가기힘든데"`.
- **상점 미끼 행 2줄 요약 · 버튼 겹침 0 · 하단 안내 2줄** (사진 제보).

### 2026-12-29 변경 (1.5.68)
- **낚싯대 10종 `_cast` 모델 휨 방향 교정** — `"낚싯대 던지면 앞대가리 뒤로 기우려지는거 고쳐"`. 샤프트 휨 각도 `−45° → −22.5° → 0° → +22.5°`(모델 반시계 = 1인칭·3인칭 모두 **뒤쪽·위로 젖힘**) → `−45° → −67.5° → −90° → −112.5°`(**물쪽 전방으로 부드럽게 휨**). 가이드 줄도 휜 샤프트 바깥을 따라가게 재배치, `FishingRodTipPos.TIP_PX` 캐스팅 10종 재계산, `raks_mobs` 재빌드. 부수 정리: 청동 낚싯대에 남아 있던 찌 술 잔여 큐브(`bob_tassel0/1`) 제거.
- **현실 릴 감는 소리** — `"미니게임 당기는소리 현실 릴 감는소리로"`. 커스텀 합성 ogg 2종 `kubejs:fishing.reel_in`(포획 범위 안 · 스피닝 릴 라쳇 짤랑) · `kubejs:fishing.reel_drag`(포획 범위 밖 · 낮고 거친 드랙 클릭).
- **미끼 소모 시점 = 미니게임 시작 순간** — `"미니게임하는순간 날라가야지"`. `startMinigame`에서 1개 차감(실패·놓침·도망·타임아웃에도 미복구 · 미니게임 미개방 시 0 · 성공 시 중복 차감 0).
- **미끼 5종 등급 가중치 계단식 상향 + 황금·용왕 `sizeBias` 하향**(대어·월척↑) — `"황금부터는 일반 사이즈 잡히는확률 확내려"`, `"황금이랑 용왕 떡밥처럼 나머지 미끼도 상향시켜"`.
- **4파츠 20종 T2~T5 성능 상향** — `"파츠들 성능을 좀더 올려줘"` → `"조금만더 올려주자"`. `line_titanium` `lineSave: 2`(줄 끊김 방지 2회 — 서버 카운터).
- **입질 대기 `1.5.66` 복구 · 게이지 충전 속도 `1.5.66` 복구** — `"물고기 입질시간 다시 원래대로 돌려"`, `"게이지 채우는속도도 올려주고"`. (`tension.half` 레어·전설·신화는 원복 시도 후 `1.5.67` 원본 유지.)

---

## 1) 미끼 5종 (2026-12-28)

일반·고급 등급 확률 상향은 0 — 각 미끼는 서로 다른 등급/대어 축을 올린다(등급 가중은 `common → uncommon → rare → legendary → mythic` 순서, 곱연산).

| # | ID | 이름 | 가격 | 스택 | 입질 bite | 포획 범위 box | 충전 charge | 감쇠 decay | 등급 가중 (일/고/희/전/신) | 대어·월척 sizeBias |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | `bait_worm` | 지렁이 미끼 | 500원 | 64 | ×0.82 | ×1.06 | ×1.12 | ×1.00 | 0.65 / 1.10 / 1.80 / 1.30 / 1.00 | ×1.00 |
| T2 | `bait_meal` | 대어 어분 떡밥 | 800원 | 64 | ×0.92 | ×1.10 | ×1.08 | ×0.90 | 0.45 / 0.90 / 2.60 / 2.20 / 1.20 | ×0.42 |
| T3 | `bait_shrimp` | 새우 미끼 | 1,000원 | 64 | ×0.86 | ×1.14 | ×1.08 | ×1.00 | 0.30 / 0.70 / 6.00 / 2.00 / 1.20 | ×1.00 |
| T4 | `bait_golden` | 황금 떡밥 | 2,600원 | 32 | ×0.80 | ×1.18 | ×1.10 | ×0.86 | **0.06 / 0.55 / 2.50 / 3.20 / 2.00** | **×0.38** |
| T5 | `bait_dragon` | 용왕의 떡밥 | 7,000원 | 16 | ×0.78 | ×1.35 | ×1.15 | ×0.80 | **0.06 / 0.55 / 2.00 / 3.00 / 12.00** | **×0.22** |

- **2026-12-29 최종 확정**(행운 0 · 맑음 · 실제 `GRADES` 가중 70/25/3.5/1.3/0.2): `summary`·`shopLines` 문구도 같은 숫자(황금 `전설 3.2× · 신화 2.0×` / 용왕 `전설 3.0× · 신화 12×`).
- **등급 분포** (행운 0 · 맑음, 일반/고급/희귀/전설/신화):

| 미끼 | 가격 | 일반 | 고급 | 희귀 | 전설 | 신화 | 희귀↑ |
|---|---|---|---|---|---|---|---|
| 지렁이 | 500원 | 56.0% | 33.9% | 7.8% | 2.1% | 0.2% | 10.1% |
| 어분 | 800원 | 47.6% | 34.0% | 13.7% | 4.3% | 0.4% | 18.4% |
| 새우 | 1,000원 | 33.7% | 28.1% | 33.7% | 4.2% | 0.4% | 38.3% |
| 황금 | 2,600원 | 13.4% | 44.0% | 28.0% | 13.3% | 1.3% | 42.6% |
| 용왕 | 7,000원 | 13.6% | 44.4% | 22.6% | 11.7% | 7.7% | 42.0% |
| (미끼 없음) | — | 70.0% | 25.0% | 3.5% | 1.3% | 0.2% | 5.0% |

- **용왕 떡밥 ×16 기대 등급 수** (행운 0): 맑음 — 일반 2.17 · 고급 7.10 · 희귀 3.61 · 전설 1.88 · **신화 1.24** / 비(×1.06/1.45/1.40/1.35) — 일반 1.80 · 고급 6.26 · 희귀 4.36 · 전설 2.19 · **신화 1.39**.
- 아이콘: `assets/kubejs/textures/item/bait_{worm,meal,shrimp,golden,dragon}.png` (32×32 RGBA, 도트), 모델 `bait_{worm,meal,shrimp,golden,dragon}.json`.
- **미끼 소모 규칙 (C-1 · C-2 · 2026-12-29 변경)** — **미니게임이 실제로 시작되는 순간(`startMinigame`) 1개 차감**. 실패·놓침·도망·타임아웃으로 끝나도 돌아오지 않는다. 미니게임이 열리기 전(찌 없음 · 수역 아님 · 커스텀 낚싯대 아님 · 세션 중복 · 이동 취소)에는 소모되지 않고, 성공(`finishSuccess`) 시 중복 차감 없다. 안내 문구: `미끼는 미니게임 시작 순간 1개 소모됩니다`.
- **미끼 선택 우선순위 (C-1)**: ① [낚싯대 커스텀 › 미끼] 탭에서 장착한 미끼(`PersistentData.fishing_equip_v1 {"bait":"..."}`)가 보조손/인벤에 있으면 그 미끼 → ② 없으면 보조손의 미끼 → ③ 없으면 미끼 없음. **인벤토리에서 최고 티어 미끼를 몰래 자동 소모하지 않는다**.
- 상점 미끼 행은 2줄 요약(`shopLines`) — 1줄은 버튼 위 전체 폭(≤192px), 2줄은 `[1개]` 버튼 왼쪽(`btnX−4`)까지만. `drawScaledLeft(maxW)` 자동 축소라 어떤 배율에서도 겹침 0.
- 용어: 사용자 문구의 `박스` 는 전부 **`포획 범위`** 로 통일(내부 필드 `boxMult` 등은 호환 유지).

---

## 2) 낚싯대 Lv.1~10 — 10종 1:1 매핑

- **아이템 10종 = 레벨 10단계 1:1**: `kubejs:rod_wood` · `rod_bamboo` · `rod_bronze` · `rod_deepsea` · `rod_dragon` · `rod_astral` · `rod_crimson` · `rod_glacial` · `rod_eclipse` · `rod_celestial`.
- 기존 5종(Lv.1~5)은 모델·텍스처·이름 그대로 보존. 신규 5종(Lv.6~10)은 이름·색감·3D 모델(`rod_<key>.json` + `rod_<key>_cast.json`)·텍스처(`textures/item/rods3d/rod_<key>(_fx).png`)·아이콘(`textures/item/rod_<key>.png`) 전부 새로 제작.
- `custom_data.fish_rod_lv` 가 있으면 그 값이 우선(1.5.66 세이브 승계), 없으면 아이템 자체 레벨(`rod_wood`=1 … `rod_celestial`=10).
- **기존 세이브 승계**: `rod_bronze` + `fish_rod_lv=7` 같은 옛 아이템은 **레벨에 맞는 신규 아이템으로 자동 변환**(이름도 새 이름) — 접속(`PlayerEvents.loggedIn`) · 40틱 자동(`migrateTick`) · `fishing:rod_request` · 낚시 시작(`onFished`) 시점에 `migratePlayerRods` → `convertRodInSlot`. 인챈트는 옮겨지지만 아래 인챈트 차단으로 효과는 0.
- 성능(표 B 그대로):

| Lv | 아이템 | 이름 | 포획 범위 boxMult | chargeMult | decayMult | biteMult | 색/컨셉 |
|---|---|---|---|---|---|---|---|
| 1 | rod_wood | 나무 낚싯대 | 1.00 | 1.00 | 1.03 | 1.00 | 기존 |
| 2 | rod_bamboo | 대나무 낚싯대 | 1.12 | 1.01 | 1.025 | 0.965 | 기존 |
| 3 | rod_bronze | 청동 낚싯대 | 1.30 | 1.02 | 1.02 | 0.93 | 기존 |
| 4 | rod_deepsea | 심해 낚싯대 | 1.40 | 1.03 | 1.015 | 0.895 | 기존 |
| 5 | rod_dragon | 용왕 낚싯대 | 1.50 | 1.04 | 1.01 | 0.86 | 기존 |
| 6 | rod_astral | 성운의 낚싯대 | 1.60 | 1.05 | 1.005 | 0.825 | 남보라 성운 · 초승달 가드 · 별빛 구슬 · 은하 룬 릴 |
| 7 | rod_crimson | 진홍 용린 낚싯대 | 1.70 | 1.06 | 1.00 | 0.79 | 진홍 용 비늘 · 흑요석 가시 · 금장 창끝 · 용안 릴 |
| 8 | rod_glacial | 만년설의 낚싯대 | 1.85 | 1.10 | 0.95 | 0.755 | 빙정 결정 · 서리 왕관 · 백은 릴 · 청백 설화 팁 |
| 9 | rod_eclipse | 일식의 낚싯대 | 2.00 | 1.14 | 0.90 | 0.72 | 흑금 · 자주 날개 · 태양 고리 릴 · 일식 구체 팁 |
| 10 | rod_celestial | 천상의 신성 낚싯대 ★각성 | 2.30 | 1.20 | 0.84 | 0.66 | 백금 · 청옥 성구 · 신성한 고리 · 천상의 날개 |

- 3D 모델 큐브 수: astral 111 · crimson 120 · glacial 119 · eclipse 126 · celestial 148 (기존 wood 48 ~ dragon 101). 가짜 손 줄·찌·바늘·루어 장식 큐브 0개, `display` 9종 통일.

### 강화 규칙 (돈만 · 성공/유지)

- **소모 재화: 원(돈)만.** 강화석·보호석·촉매 없음.
- **결과: `성공` 또는 `유지` 둘뿐.** 실패(유지) 시 레벨·아이템·이름 그대로, 하락 0% · 파괴 0%.
- **성공하면 스택이 다음 레벨 전용 아이템으로 바뀐다**(10종 1:1). 아이템 1개만 유지(복제·파괴 없음).
- Lv.1 나무 낚싯대만 상점에서 5,000원에 직접 구매(중복 보유 차단). Lv.2~10은 상점에서 못 산다. 구버전 패킷 `fishing:shop_upgrade`는 강화 탭 안내만.
- 강화 대상: ① 주손 ② 보조손 ③ 보유 중 가장 높은 레벨. 레이트리밋 250ms · 실패·교체 실패 시 비용 환불.

| 강화 | 성공률 | 유지율 | 1회 비용 | 성공까지 기대 시도 | 기대 소모 비용 | 기대 누적 비용(Lv.1 5,000원 포함) |
|---|---|---|---|---|---|---|
| Lv.1 → 2 | 80% | 20% | 8,000원 | 1.25회 | 10,000원 | 15,000원 |
| Lv.2 → 3 | 70% | 30% | 15,000원 | 1.43회 | 21,429원 | 36,429원 |
| Lv.3 → 4 | 60% | 40% | 27,000원 | 1.67회 | 45,000원 | 81,429원 |
| Lv.4 → 5 | 50% | 50% | 40,000원 | 2.00회 | 80,000원 | 161,429원 |
| Lv.5 → 6 | 35% | 65% | 56,000원 | 2.86회 | 160,000원 | 321,429원 |
| Lv.6 → 7 | 25% | 75% | 73,000원 | 4.00회 | 292,000원 | 613,429원 |
| Lv.7 → 8 | 18% | 82% | 95,000원 | 5.56회 | 527,778원 | 1,141,206원 |
| Lv.8 → 9 | 12% | 88% | 123,000원 | 8.33회 | 1,025,000원 | 2,166,206원 |
| Lv.9 → 10 | 8% | 92% | 160,000원 | 12.50회 | 2,000,000원 | 4,166,206원 |

- 기대 누적 비용 ≈ **4,166,206원**(Lv.5 ≈ 161,429 · Lv.7 ≈ 613,429 · Lv.9 ≈ 2,166,206). 하락·파괴가 없어 최악도 "매 시도 비용 × 시도 횟수".
- 최대 레벨(Lv.10)에서는 강화 요청을 거부(비용 차감 없음).

### 인챈트 차단 (2026-12-28)

- `RaksFishingRodItem.isEnchantable → false`, `getEnchantmentValue → 0`. 옛 세이브에 붙어 있던 인챈트는 `inventoryTick`에서 `ENCHANTMENTS` 컴포넌트를 떼어 낸다.
- `RaksFishingRodItem.lureSpeedTicks`는 `lure` 인챈트 보정을 더하지 않고, `use()`의 `luck` 은 0 고정. `Fishing_Server_v1.js` `luckLevelOf(p)` 는 항상 0을 돌려준다(행운의 바다 효과 0).

### 입질 대기 (`lureSpeedTicks` · 2026-12-29 `1.5.66` 복구)

`waitMs = 8200(5200~11200 평균) × 낚싯대 biteMult × 찌 biteMult × 미끼 biteMult × (비 0.88)`, floor 1800ms → `lure = clamp(round(400 − waitMs/50), 0, 560)`(바닐라 `nextInt(100,600) − lureSpeed`, `nextInt(20,80)` 평균 400틱 기준).
찌 biteMult 는 `fishing_parts_v2` 의 장착 찌(T2 0.90 · T3 0.82 · T4 0.74 · T5 0.65 — 2026-12-29 개성 강화).

| 조건 | 평균 대기 (2026-12-29 · 1.5.66 복구) |
|---|---|
| Lv.1 무장비 · 맑음 | **8.2초** (5.2~11.2초 평균) |
| Lv.5 + 카본찌(×0.65) + 지렁이(×0.82) | **3.76초** (8.2 × 0.86 × 0.65 × 0.82) |
| Lv.10 + 카본찌(×0.65) + 용왕 떡밥(×0.78) | **2.74초** |
| Lv.10 + 기본찌(×1.00) + 용왕 떡밥 · 비 | **3.71초** (4.22 × 0.88) |

---

## 3) 현실적 4파츠 20종 (수집형 · `PersistentData.fishing_parts_v2 {owned, equip}`)

- 기본 파츠 4종은 무료(처음부터 보유·장착). 유료 16종은 1회 구매로 영구 보유.
- **2026-12-28 가격 개편 + 전면 초기화**: 저장 키를 `fishing_parts_v1` → **`fishing_parts_v2`** 로 변경. v1 이 남아 있으면(접속·`rod_state` 조회·파츠 조회·낚시 시작·40틱 정리) **중복 제거한 `owned` 를 옛 가격표로 합산해 딱 1회 환불**(기존 지갑 `depositMoney`) 후 **v1 키 삭제 → v2 는 기본 T1 파츠만 보유·장착으로 초기화**. 두 번째부터는 환불 0. 안내: `[낚시] 파츠 가격 개편으로 기존 파츠가 초기화되어 이전 구매가 {금액}원이 환불되었습니다.`
- 옛 가격표(1회 환불 기준): bobber_hole 40,000 · bobber_bar 90,000 · bobber_led 160,000 · bobber_carbon 300,000 · reel_aluminum 50,000 · reel_spinning 120,000 · reel_baitcast 200,000 · reel_titanium 380,000 · line_mono 25,000 · line_pe 70,000 · line_fluoro 140,000 · line_titanium 280,000 · hook_barbed 35,000 · hook_double 80,000 · hook_carbon 170,000 · hook_titanium 320,000 (T1·미지 = 0). T5 풀세트 = **1,280,000원**.

| 종류 | ID | 이름 | 가격 | 효과 |
|---|---|---|---|---|
| 찌 | `bobber_basic` | 기본 빨간 찌 | 무료 | 없음 |
| 찌 | `bobber_hole` | 구멍찌 | 70,000원 | 입질 대기 ×0.90 (주황·검정 구멍찌) |
| 찌 | `bobber_bar` | 막대찌 | 180,000원 | 입질 대기 ×0.82 (입질 시인성↑) |
| 찌 | `bobber_led` | 형광 전자찌 | 360,000원 | 입질 대기 ×0.74 (야간 LED) |
| 찌 | `bobber_carbon` | 카본 토너먼트찌 | 700,000원 | 입질 대기 ×0.65 |
| 릴 | `reel_wood` | 나무 감개 릴 | 무료 | 충전 ×1.05 |
| 릴 | `reel_aluminum` | 알루미늄 릴 | 90,000원 | 충전 ×1.16 · 포획 범위 ×1.04 |
| 릴 | `reel_spinning` | 고속 스피닝 릴 | 220,000원 | 충전 ×1.28 · 포획 범위 ×1.08 |
| 릴 | `reel_baitcast` | 베이트캐스팅 릴 | 440,000원 | 충전 ×1.42 · 포획 범위 ×1.12 |
| 릴 | `reel_titanium` | 티타늄 토너먼트 릴 | 850,000원 | 충전 ×1.60 · 포획 범위 ×1.18 |
| 낚싯줄 | `line_nylon` | 기본 나일론줄 | 무료 | 없음 |
| 낚싯줄 | `line_mono` | 형광 모노줄 | 60,000원 | 감쇠 ×0.88 |
| 낚싯줄 | `line_pe` | 합사 PE라인 | 150,000원 | 감쇠 ×0.78 · 줄 끊김 방지 **1회** |
| 낚싯줄 | `line_fluoro` | 플루오로카본줄 | 320,000원 | 감쇠 ×0.68 · 줄 끊김 방지 **2회** |
| 낚싯줄 | `line_titanium` | 티타늄 코팅줄 | 650,000원 | 감쇠 ×0.58 · 줄 끊김 방지 **3회** |
| 바늘 | `hook_iron` | 기본 철 바늘 | 무료 | 없음 |
| 바늘 | `hook_barbed` | 미늘 바늘 | 80,000원 | 희귀 ×1.15 · 전설 ×1.10 · 치우침 ×0.85 |
| 바늘 | `hook_double` | 쌍바늘 | 180,000원 | 희귀 ×1.25 · 전설 ×1.22 · 치우침 ×0.76 |
| 바늘 | `hook_carbon` | 탄소강 대어 훅 | 380,000원 | 희귀 ×1.35 · 전설 ×1.38 · 신화 ×1.50 · 치우침 ×0.68 |
| 바늘 | `hook_titanium` | 티타늄 마스터 훅 | 800,000원 | 희귀 ×1.50 · 전설 ×1.60 · 신화 ×1.85 · 치우침 ×0.60 |

> 2026-12-29 — 4파츠 개성 강화안 확정: 찌=입질 대기 특화 · 릴=충전+포획 범위 특화 · 낚싯줄=감쇠+줄 끊김 특화 · 바늘=등급+대어 특화. **가격은 그대로(T5 풀세트 3,000,000원)**, `summary` 문구는 새 수치와 일치. T1 기본 파츠는 그대로.
> (가격표는 2026-12-28 개성 강화 전 v2 → v3 인하 가격: 찌 70/180/360/700천 · 릴 90/220/440/850천 · 낚싯줄 60/150/320/650천 · 바늘 80/180/380/800천.)

### 합산식 (`modsOf(rod, bait, parts)`)

- 포획 범위 = 낚싯대 × 릴 (× 미끼) · 충전 = 낚싯대 × 릴 (× 미끼) · 감쇠 = 낚싯대 × 낚싯줄 (× 미끼) · 입질 = 낚싯대 × 찌 (× 미끼) · 대어·월척 = 바늘 (× 미끼) · 등급 가중 = 바늘 × 미끼 · 줄 끊김 방지 = 낚싯줄 `lineSave` (1/2/3회).
  (2026-12-29 개성 강화: 찌는 입질 대기만 · 릴은 충전+포획 범위만 · 낚싯줄은 감쇠+줄 끊김만 · 바늘은 등급 가중+대어 치우침만 담당한다. `partsMods` 합산식 자체는 그대로라 새 효과 배분이 그대로 들어간다.)

### 줄 끊김 방지 (`lineSave` 횟수제)

미니게임 진행도가 0에 닿는 순간, **남은 횟수(`lineSaveLeft`, 시작 = 파츠 `lineSave`)만큼** 진행도를 0.15로 구제하고 `fishing:minigame_feedback {kind:'linesave'}` → 클라 \"줄 끊김 방지! 1회 구제\". 합사 PE라인(T3) = 1회 · 플루오로카본줄(T4) = 2회 · 티타늄 코팅줄(T5) = **3회** — 남은 횟수가 0일 때 다시 0에 닿으면 실패. 되감기 스냅샷에도 `lineSaveLeft` 를 보존한다. **줄 끊김 방지가 한 번이라도 발동하면 그 라운드는 완벽 포획이 아니다.**

---

## 4) 미니게임 규칙 변경 (2026-12-28)

- **포획 범위(`inBox`) 클램프**: 고급 낚싯대·미끼로 `halfEff` 가 커지면 범위 중심이 끝에 닿을 때 초록 막대가 트랙 밖으로 삐져나가던 문제 수정 — `FishingCore.clampZone(zone, halfEff)` 로 중심을 `[halfEff, 1−halfEff]` 로 고정(`stepTension`), 클라 렌더에서도 `gx/gw` 를 트랙 `[barX, barX+barW]` 안쪽으로 `Math.max/Math.min` 클램프.
- **완벽 포획(`perfect`) 엄격화**: 미니게임 시작 **0.25초 유예 이후부터 포획 종료까지 `inBox` 를 한 번이라도 벗어나면 `everLeftBox = true` → `perfect=false`**(복귀해도 완벽 아님). 줄 끊김 방지 발동 시에도 `everLeftBox=true`. `perfect = !everLeftBox && lowest >= 0.20`. 되감기 스냅샷(`hist`)에도 `everLeftBox` 보존.
- **충전 속도 (`chargeRate`) — 2026-12-29 `1.5.66` 복구**: 등급별 `chargeRate` = 일반 **0.34** · 고급 **0.32** · 희귀 **0.30** · 전설 **0.28** · 신화 **0.27**. `FISHING.chargeCurve = 0.5` → 유효 충전 = `1 + (chargeMult − 1) × 0.5`. 완벽 유지(mult 1) 기준 최소 포획 시간 = `0.70 / chargeRate`:

| 등급 | 2026-12-28 완화 | 2026-12-29 복구(`1.5.66`) 최소 포획(초, mult 1) | 최대 세팅(Lv.10×릴T5×용왕떡밥 충전 ×1.822 → 유효 ×1.411) |
|---|---|---|---|
| 일반 | 5.0 (0.140) | **2.06** | 1.46 |
| 고급 | 5.6 (0.125) | **2.19** | 1.55 |
| 희귀 | 7.95 (0.088) | **2.33** | 1.65 |
| 전설 | 11.3 (0.062) | **2.50** | 1.77 |
| 신화 | 13.5 (0.052) | **2.59** | 1.84 |

- **커서 감도 완화** (`cursorV` / `cursorAccel`): 일반 0.50/12(유지) · 고급 0.56/14→**0.52/12** · 희귀 0.64/17→**0.52/12** · 전설 0.68/19→**0.48/10** · 신화 0.76/24→**0.42/8.5**.
  정지 상태 짧은 탭 Δpos(최대 25ms 스텝): 일반 50ms 0.0101 · 80ms 0.0183 (범위폭 0.220) / 고급 0.0105 · 0.0191 (0.150) / 희귀 0.0105 · 0.0191 (0.105) / 전설 0.0082 · 0.0152 (0.065) / 신화 0.0062 · 0.0116 (0.0374) — 50~80ms 한 번의 탭이 어떤 등급에서도 포획 범위 폭(`half×2`)을 넘지 않는다.
- **릴 감는 소리 — 현실 릴 ogg 2종** (2026-12-29 · 클라): `hold` 중에만 140ms 쿨다운으로 재생(매 틱 도배 금지).
  - 포획 범위 안(`inBox`): **`kubejs:fishing.reel_in`** (스피닝 릴 라쳇 짤랑·차르륵) · 피치 `0.92 + progress×0.38` · 볼륨 `0.22 + progress×0.06`(0.22~0.28)
  - 포획 범위 밖(`!inBox`): **`kubejs:fishing.reel_drag`** (낮고 거친 금속 드랙 클릭) · 피치 `0.78 + progress×0.22` · 볼륨 `0.20 + progress×0.05`(0.20~0.25)
  - 사운드 파일: `assets/kubejs/sounds/fishing/reel_in.ogg`(0.16초 · 5,207B) · `reel_drag.ogg`(0.17초 · 5,203B), `assets/kubejs/sounds.json` 에 `fishing.reel_in` · `fishing.reel_drag`(category `player`) 등록. 클라에서는 `SoundEvent.createVariableRangeEvent(ResourceLocation)` 로 재생(등록 없이 sounds.json 조회).
  - 결과·취소·창 열림·로그아웃·타임아웃에서 즉시 정지(누수 0).

---

## 5) UI (낚싯대 커스텀 탭 · 상점)

- 상단 서브탭 6개: **`[강화] [찌] [릴] [낚싯줄] [바늘] [미끼]`** + 우측 **종합 스탯 카드**(장착 5종 + 포획 범위 지수·충전 배율·감쇠 배율·입질 대기·대어·월척·줄 끊김 방지).
- `[강화]`: **10칸 트랙**(나무·대나무·청동·심해·용왕·성운·진홍·만년설·일식·천상, 노드 10개 1:1) · 현재→다음 미리보기(이름이 길면 2줄: `Lv.7 진홍 용린 낚싯대` / `→ Lv.8 만년설의 낚싯대`) · 성능 비교 · 성공 확률 게이지 · 비용 · `강화하기`. 헤더 아이콘 `kubejs:rod_celestial`.
- `[찌][릴][낚싯줄][바늘]`: 5종 목록(아이콘 · 이름 · 효과 요약(포획 범위) · 가격) + `장착`/`장착 중`/`구매`.
- `[미끼]`: 5종 목록 2줄 요약(`shopLines`, 보유 수) + `장착`/`교체`/`장착 중`.
- 상점 탭: 미끼 5행(2줄 요약 + `[1개]/[10개]` 버튼, 버튼은 `rx+134`·`rx+180`, `ry+19..34`) + 낚싯대 Lv.1 1줄 + 10종 매핑 안내(`Lv.1 나무 → 2 대나무 → 3 청동 → 4 심해 → 5 용왕` / `6 성운 → 7 진홍 용린 → 8 만년설 → 9 일식 → 10 천상`) + 하단 안내 2줄(패널 안쪽 폭 `WIN_W−36`, `← 메뉴로` 버튼 y=276 위).

---

## 6) 인월드 렌더 · `raks_mobs` (jar 재빌드)

- **낚싯대 10종 등록** (`RaksRodItems`): `ROD_ASTRAL` · `ROD_CRIMSON` · `ROD_GLACIAL` · `ROD_ECLIPSE` · `ROD_CELESTIAL` 추가(+크리에이티브 탭). `RaksFishingRodItem.rodLevelOf` = `fish_rod_lv` 태그 우선 else 아이템 자체 레벨(1~10).
- **1인칭 낚싯줄 시작점 = 실제 모델 팁**: `FishingRodTipPos.TIP_PX` 10종×2(기본/캐스팅), `firstPersonViewTip` 순수 계산(단위 테스트용). `FishingHookRendererMixin` 파라미터명 정정: `getPlayerHandPos(Player, float swingSin, float partialTicks)`(2번째 float 은 `Mth.sin(sqrt(attackAnim)π)` 휘두름 값, 3번째가 partialTicks) — partialTicks 전달.
- **낚싯줄 렌더 수정**: `RenderType.lineStrip()` 공유 버퍼는 여러 찌의 줄을 한 폴리라인으로 이어 붙여 내 줄이 다른 플레이어의 찌와 V자로 이어지던 버그 → **`RenderType.lines()` 독립 선분 32정점**(분절마다 2정점). y 식은 바닐라 `dy·(f²+f)·0.5+0.25` 로 바로잡음(기존 `(dy·f·f+f)·0.5` 이식 오류로 손 끝이 팁에 닿지 않던 문제).
- **찌·바늘·줄**: 찌는 카메라 빌보드 0.5배, **아랫변을 정확히 훅 좌표(수면 local y=0)** 에 맞춤, 바늘은 −0.30블록(0.25배). 형광 전자찌(`bobber_led`)는 **`LightTexture.FULL_BRIGHT` + 가산 발광 글로우 쿼드(`RenderType.eyes(bobber_led_glow.png)`, 2장, 맥동)** 로 낮/밤 모두 불빛. 내 찌는 내 장착 파츠, 다른 플레이어 찌는 서버가 동기화한 그 플레이어의 장착 파츠(`fishing:player_parts` → `FishingRodTipPos.PLAYER_PARTS`, 동기화 전에는 기본 외형 `bobber_basic`·`hook_iron`·`line_nylon` 폴백) + 3인칭 손 위치.
- **입질·포획 파티클 위치**: `playBiteHint` · `finishSuccess` 파티클을 플레이어가 아니라 **찌 위치(`s.hookPos` = hook.getX/Y/Z, 폴백 blockPos+0.5,+0.25,+0.5)** 에서 터뜨림(수면의 찌에서 물고기가 무는 것이 보이게).
- jar: `python3 mods-src/raks_mobs/build.py` → `pack/mods/raks_mobs-1.0.0.jar` 교체(클래스 63 · 리소스 327, 신규 텍스처 `assets/raks_mobs/textures/entity/bobber_led_glow.png`).

### 낚싯대 `_cast` 모델 휨 방향 교정 (2026-12-29 · 1.5.68)

- **원인**: `rod_<key>_cast.json` 샤프트 세그먼트 휨 각도가 `−45° → −22.5° → 0° → +22.5°` 로 모델 XY 평면에서 **반시계(+)** 로 꺾여 있었다. 1인칭(`firstperson_*` rot `[0, 90, 25]`)에서 모델 +Y 는 **뒤쪽·위**(카메라 +z) 방향이므로, 이 휨은 던진 상태에서 로드 앞부분을 **뒤로 젖히는** 각도였다(3인칭 `[0, 90, 55]` 에서도 같은 방향).
- **수정**: 10종 전부 샤프트 휨 각도를 `−45° → −67.5° → −90° → −112.5°`(시계 방향 = 모델 +X = **물쪽 전방**)로 교체. 마지막 세그먼트는 1인칭 뷰 공간에서 거의 정전방(0, +0.04, −1.0)을 향한다. 가이드 링·밴드는 직선 구간(누적 9.5 유닛) 안에 그대로 있고, 마지막 가이드 → 휜 샤프트 **바깥(+perp)쪽** → 팁 순서로 줄(`line_tip0..6`)을 폴리라인으로 재배치(기존 -45/+45 두 조각 폐기). 팁 장식은 `seg_last_ang`/`tip_dir` 를 따라 자동 회전.
- **`FishingRodTipPos.TIP_PX` 캐스팅 10종 재계산**: 휘어 누운 자세에서는 '최상단' 이 휨 중간이 되므로, **캐스팅은 팁 방향(−112.5°) 최전방 꼭짓점**(줄 요소 제외) 기준으로 변경. 기본(대기) 값은 그대로.
- **부수 정리**: 청동 낚싯대 `rod_bronze.json` · `rod_bronze_cast.json` 에 남아 있던 찌 술 잔여 큐브 `bob_tassel0/1` 2개 제거(찌가 모델에서 제거된 뒤 남은 떠 있는 점).
- 미리보기: `/workspace/downloads/fishing_rod_cast_tilt_fix.png` (수정 전/후 1인칭 3종 + 3인칭 옆 시점).

---

## 7) QA 결과 (2026-12-28 · 1.5.68 재검증 2026-12-29 · 실제 Rhino 2101.2.7-build.85)

- `audit_qa/run_all.py`: **9/9 ALL PASS** (rhino parse 0 err · redecl 0 · block-scope var 0 · lint fatal 0 · events 0 unknown · ids 0 missing · channels 0 real · load smoke client 130/0 · server 157/0). `Uint8Array` 금지 토큰 0건.
- Rhino 하네스(`rod10_work/qa/test_rod10.js` — `test_forge/mocks.js` + v2/v3/ui_fix 목 + `mocks_rod10_ext.js` + Wallet/Shared/Server/Client): **1,115 체크 / 0 실패 / `console.error` 0** (1.5.68: 미끼 5종 최종 배율·sizeBias·분포 notes · 파츠 T2~T5 상향 · `lineSave 2` 티타늄 줄 2회 구제 · 미끼 미니게임 시작 순간 소모/실패 미복구/성공 중복 0/미개방 0 · 입질 대기 1.5.66 복구 8.2초 · chargeRate 0.34~0.27 · 커스텀 릴 ogg `reel_in`/`reel_drag` ID·피치·볼륨 0.20~0.28).
  - Shared: 미끼 5종 표(황금 6.5/2.4 · 용왕 3.5/24, `summary`·`shopLines` 일치, 용왕 떡밥 ×16 기대 등급) · 낚싯대 10종 ID/이름/성능표 B · `rodLevelOfTag` legacy 1~10 · 강화 확률 80~8%·비용·기대 누적 4,166,206원 · 파츠 20종 신가격 · 옛 가격표 · `박스`→`포획 범위` 전 사용자 문구(GRADES hint · BAITS desc/summary/shopLines · PARTS summary · 툴팁 · 로드 desc) 0건 · wait/chargeCurve/chargeRate · `clampZone` 불변식(전 등급 × 최대 boxMult × 양 홀드 × 4,000 스텝 × 되감기) · 커서 감도·탭 Δpos.
  - Server: 상점 Lv.1·미끼 · rod_state(신확률 80/20) · 강화 성공/유지/잔액부족 · **Lv.1→10 사슬 강화 아이템 ID 10종 전환**(rod_wood→bamboo→bronze→deepsea→dragon→astral→crimson→glacial→eclipse→celestial, 누적 597,000원, 1개만 유지) · Lv.10 차단 · parts 새 가격 구매/장착 · C-1/C-2 미끼 · **파츠 v1→v2 1회 환불**(T5 풀세트 1,280,000원 1회 · 재조회 0원 · 중복 ID 1회 · 낚시 시작 시 환불 · 기본 파츠만 0원 · v1 삭제 · v2 기본 초기화 · 초기화 후 T5 장착 차단) · **세이브 승계**(rod_bronze+7→rod_crimson 등 6케이스, 무태그 기존 5종 보존, 40틱 자동, onFished 시작 시, 10종 rodLevel) · **완벽 포획 엄격**(전 구간 유지→perfect · 0.25초 이후 이탈→caught · 유예 0.25초 안 이탈만→perfect · lineSave 발동→caught) · 파티클 hookPos · M-1/M-4/되감기/줄끊김 회귀 0.
  - Client: 6 서브탭 · 10종 트랙 라벨 · 미리보기 2줄 · 헤더 `rod_celestial` · 포획 범위 용어 · **상점 미끼 행 텍스트 끝 ≤ `[1개]` 버튼 x−4 (최소 여유 4.00px)** · 하단 안내 2줄 잘림 0 · **초록 포획 막대 트랙 클램프(blit 실측)** · **릴 소리**(hold=false 무음 · 140ms 쿨다운 · progress 0.1→1.00 / 0.8→1.35 · !inBox 0.85/vol 0.09 · 종료·취소 후 0회) · 아크 59/60 · resync · 클릭 패킷.
- `RodTipMathTest`(Java, 실제 클래스 + JOML): 10종×기본/캐스팅×좌/우손×FOV 70/90 — **220 체크 / 0 실패** (view 공간 팁 z<0, 화면 NDC 안, 왼손은 ARM_X 오프셋만큼 이동한 같은 회전). 1.5.68 재계산 캐스팅 팁 기준 재통과.
- `raks_mobs` jar 빌드 성공(63 클래스 · 327 리소스, 4,240,531B) · `pack/mods/raks_mobs-1.0.0.jar` 교체 확인.
- 미리보기 이미지: `/workspace/downloads/fishing_rods_10_preview.png` (기존 Lv.1~5 vs 신규 Lv.6~10 GUI 렌더·아이콘·성능·비용/확률) · `/workspace/downloads/fishing_rod_cast_tilt_fix.png` (1.5.68 `_cast` 휨 방향 전/후 비교).

### 실서버 인게임 미검증 항목

- `FishingHookRendererMixin` · `FishingHookKitRenderer`(줄 LINES · LED 글로우 · 찌 아랫변 수면 정렬)의 실제 화면 확인.
- 새 낚싯대 5종 3D 모델·텍스처·아이콘의 인게임 로딩/외형과 1인칭 팁 위치(`FishingRodTipPos` 새 5종 TIP_PX).
- `RaksFishingRodItem` 인챈트 차단(인챈트 테이블·모루)과 옛 인챈트 제거 동작, `luckLevelOf` 0.
- `isEnchantable`·`getEnchantmentValue` 외 NeoForge 후크(책 인챈트 등)는 미오버라이드 — 바닐라 인챈트 테이블/모루에서 실제 차단되는지 확인 필요.
- 파츠 v1→v2 환불의 실제 지갑 반영·메시지, 강화·구매 잔액 동기화.
- 릴 소리 볼륨·피치 체감(실제 사운드 매니저), 0.25초 유예 완벽 판정의 체감.
- 3D 물고기 · 대형어 화면 크기(이전 개편 항목 그대로).

---

## 8) 2026-12-29 (1.5.70 포함) — 낚싯줄 시작점 · 만세 포즈 · 물고기 투명 테두리 · 머리 위 높이 · swordfish 지느러미 복원

### 낚싯줄 1인칭·3인칭 시작점 = 실제로 그려진 낚싯대 모델 팁
- **원인**: 1인칭 손 poseStack 에는 정적 `firstperson_*` 변환 말고도 매 프레임 상태 변환이 더해진다 — `renderHandsWithItems` 의 **sway** `Rx((viewXRot−xBob)·0.1)`·`Ry((viewYRot−yBob)·0.1)`, `renderArmWithItem` 의 **스윙 이동 + applyItemArmAttackTransform**, **장착 딥(equipProgress)**, **applyItemArmTransform**. `yBob += (getYRot()−yBob)·0.5`(LocalPlayer.aiStep) 라서 yaw 가 ±180° 를 넘는 프레임(북쪽 근처에서 시선 조절)에는 sway 가 최대 ±18° 까지 벌어지고, 그려진 낚싯대가 화면에서 돌아간다. 형락님 사진 실측 = 카메라 원점 기준 **Ry −15.0°**(yaw 179→−179 · partial 0.84 → swayY −15.036° 와 일치), 줄 시작점 화면 오차 **516px**. 3인칭은 `thirdPersonHand = eye + look·0.45, y−0.25` 라는 임의 점을 써서 실제 로드 끝과 **1.43~1.62블록** 어긋났다.
- **수정**: `ItemRendererMixin` 이 `ItemRenderer.renderStatic(LivingEntity, ItemStack, ItemDisplayContext, leftHand, PoseStack, …)` HEAD 에서 그 프레임의 poseStack 행렬을 `FishingRodTipPos.captureRenderPose` 로 넘긴다 → `ItemTransform.apply(leftHand)`(20개 모델 공통 display 값) 와 `translate(−0.5)` 를 곱해 팁 꼭짓점을 변환 = **그려진 모델 팁과 1:1**(1인칭 sway·스윙·장착딥·3인칭 팔 포즈 모두 포함). 1인칭은 뷰 공간으로 저장(현재 카메라 회전 재적용), 3인칭은 카메라 기준 월드 벡터 → `camera.getPosition()+v`. `anchoredTipOrNull` 이 1순위, 캡처 만료 시 `firstPersonTipOrNull`(sway·swing 포함 정적식) 폴백, 그다음 바닐라 `getPlayerHandPos` 3인칭 식.
- 좌손 보정: JSON `*_lefthand`(오른손 값의 거울 −Y,−Z) + `ItemTransform.apply(true)` 재반전 → **좌·우손 아이템 변환은 같고 팔 위치 side·0.56 만 다르다**(예전 코드는 한 번만 뒤집어 좌손 팁이 어긋났다).
- 검증: `RodTipFixTest`(Java·JOML, 실제 컴파일 클래스) **422 PASS / 0 FAIL** — 1인칭 정적식 vs 바닐라 바이트코드 참조 체인 최대 오차 6.0e-05블록, 캡처 vs 참조 2.4e-07블록(10종×기본/캐스팅×좌/우×4상태), 3인칭 캡처 vs `ItemInHandLayer`+thirdperson 참조 2.4e-07블록, 옛 thirdPersonHand 오차 1.43~1.62블록→0. `py_chain.py` 사진 상태 재현: sway −15.036°, 수정 전 516px → 수정 후 0px(캡처)·34px(정적 폴백, 사진 실측 오차 범위). 미리보기 `/workspace/downloads/fishing_line_tip_fix_preview.png`.

### 물고기 만세 포즈 — 다른 플레이어(Epic Fight 렌더 경로)에서도 보이게
- **원인**: EpicFight 21.18 은 `RenderLivingEvent.Pre`(`RenderEngine.epicfight$renderLivingPre`)에서 `entitypatch.overrideRender()` 가 true 인 플레이어를 자체 아마추어 모델(`PPlayerRenderer`)로 그리고 바닐라 렌더를 취소한다. `AbstractClientPlayerPatch.overrideRender = ClientConfig.enableOriginalModel ? isEpicFightMode() : true` 이고 `PlayerPatch.playerMode` 기본값이 **EPICFIGHT** 라서, 서버→관찰자 모드 동기화가 없는(생활 월드=처음부터 VANILLA 라 "변경" 없음) 상대는 관찰자 클라이언트에서 EPICFIGHT 로 남는다. 인벤토리 미리보기는 바닐라 `PlayerRenderer/PlayerModel` 이라 `PlayerModelMixin`(만세)이 적용되고, 월드 3인칭은 EpicFight 아마추어 렌더가 바닐라 모델 팔을 덮어써(`syncVanillaModelPose` → `VanillaPoseSync`) 만세가 사라졌다.
- **수정**: `EpicPlayerVanillaRenderMixin` — `AbstractClientPlayerPatch.overrideRender()` HEAD 에서 `FishShowPose.isPosing(original)` 이면 false 반환 → 물고기를 들고/자랑 중인 플레이어는 모드·동기화 상태와 무관하게 바닐라 `PlayerRenderer` 로 그려져 `PlayerModelMixin`(만세)·`ItemInHandLayerMixin`(물고기 숨김)·`FishRenderEvents.Post`(머리 위 3D 물고기)가 모든 시점에서 동일하게 적용된다.

### 물고기 지느러미·꼬리 "투명 테두리 뚫림" (깊이 버퍼)
- **원인**: GeckoLib `AutoGlowingGeoLayer` 는 `geo_glowing_layer` RenderType(rendertype_entity_translucent_emissive 셰이더 · TRANSLUCENT 블렌드 · **depth write ON** · **alpha discard 없음**)으로 **53종 전부**를 한 번 더 그렸다(glowmask 가 비어 있는 종 포함) → 지느러미/꼬리 쿼드 안의 `alpha=0` 픽셀까지 보이지 않는 깊이를 써서, 물고기 뒤에 나중에 그려지는 수면·지형이 사각형으로 뚫려(하늘이 비침) 보였다.
- **수정**: `Fish3DRenderer.FishGlowLayer` 로 교체 — 발광 픽셀이 실제로 있는 4종(`fish_anglerfish`·`fish_dragon_carp`·`fish_golden_carp`·`fish_oarfish`)만, glowmask PNG 자체를 `RenderType.entityCutoutNoCull` 로, `FULL_BRIGHT` 로 다시 그린다. 본체는 `entityCutoutNoCull` 고정 유지. 텍스처 5종의 반투명 프린지(anglerfish 29 · oarfish 151 · pufferfish 15 · seadragon 42 · sunfish 3 px, `0<alpha<255`)는 255 로 정리, `fish_octopus_glowmask` 의 투명 베이스 위 유령 발광 픽셀 1개는 제거.

### 머리 위 만세 들기 높이 — 실제 바운딩 박스 기준 손끝 정렬
- HumanoidModel 박스 실측: 머리 꼭대기 1.875 · 모자 겉층 1.904 · 머리 반폭 0.264블록 · 만세 팔(ARM_X −190°·ARM_Z ±14°) 손끝 최고점 **1.911**(오른손)/1.883(왼손). 기존 상수 `SHOW_HAND_Y 2.20` 은 손끝보다 +0.29, 큰 물고기는 `sizeLift`(최대 0.62)까지 더해져 +0.45 이상 허공에 떠 있었다.
- **수정**: `bellyY = max(1.911 + 0.02 + sizeLift(0.008/블록·상한 0.05), 1.904 + 0.264·tan|rollW| + 0.01)` 로 매 프레임 정렬 → 작은 물고기는 손끝 +0.02~0.04 에 얹히고, roll 최대 −8.5° 에서도 머리/모자 위를 뚫지 않는다. 1인칭 트로피 뷰 `FP_OVERHEAD_Y 0.42 → 0.30`. `FishItems.BOTTOM` 은 GeckoLib 규약(`load_geo_gl`/`bone_matrices_gl`) 53종 bbox minY 재실측 결과 전부 0 으로 정리.

### fish_swordfish 지느러미 복원 (6f8bf56 회귀)
- `6f8bf56` 의 `fix_swordfish()` 가 `min(size) <= 0.05` 인 0.02px 두께 판 큐브 **23개**(body 8 · tail 15 — 주둥이·등·가슴·배 지느러미·꼬리 갈라짐)를 삭제해 몸통 21큐브만 남았었다. `6f8bf56~1` 원본 44큐브를 그대로 복원(음수 uv_size 21면 정규화)하고, 텍스처의 alpha=0 을 샘플하던 면 12개를 같은 색 계열의 전부 불투명 영역으로 재매핑 → **44큐브 · 172면 · 100% 불투명 텍셀**. bbox 다시 minY 0 · Lz 58.826 · Ly 23.413(SIZE 표와 일치).

---

## 9) 2026-12-29 (1.5.70 포함) — 타 플레이어 낚시 파츠(찌·줄·바늘·LED) 외형 동기화

- **원인**: `FishingHookKitRenderer.render` 가 `local ? localBobber/localLine/localHook : "bobber_basic" · "hook_iron" · "line_nylon"` 로 다른 플레이어의 찌·줄·바늘을 항상 기본 외형으로 고정했다 → 파츠를 바꿔도 본인 화면에만 보였다.
- **raks_mobs (`FishingRodTipPos` + `FishingHookKitRenderer`)**:
  - `FishingRodTipPos.PLAYER_PARTS`(`ConcurrentHashMap<String,String[]>`) `uuid → { bobber, line, hook }` + 공개 API `setPlayerParts(uuid, bobber, line, hook)` · `removePlayerParts(uuid)` · `clearPlayerParts()` · `playerPartsOrNull(uuid)`. 값이 비거나 접두사가 틀리면 각각 기본 파츠로 채운다.
  - 렌더러: 소유자가 내가 아니면 `PLAYER_PARTS` 에서 찌·줄·바늘을 읽어 **줄 색(`lineColor`)·바늘 스프라이트·찌 빌보드·LED 발광(`FULL_BRIGHT` + `bobber_led_glow` 글로우 쿼드)** 까지 내 찌와 똑같이 그린다. 동기화 값이 없을 때만 기본 외형 폴백. 줄 이름도 5종 화이트리스트(`line_nylon`·`line_mono`·`line_pe`·`line_fluoro`·`line_titanium`)로 정규화.
- **KubeJS (`Fishing_Server_v1.js` + `Fishing_Client_v1.js`, 채널 `fishing:player_parts` 서버→클라)**:
  - 서버: 장착 파츠 `{ uuid, bobber, line, hook }` 를 `PlayerEvents.loggedIn`(접속 — 본인 브로드캐스트 + 온라인 전체 스냅샷을 접속자에게) · `partEquip`(파츠 장착/교체 성공) · `fishing:rod_request`(낚시 UI 열기) · `hookWatchTick` 첫 관측(캐스팅으로 찌가 새로 생긴 순간)에 온라인 전체(본인 포함)에게 브로드캐스트한다. `PlayerEvents.loggedOut` 은 `{ uuid, remove: 1 }` 로 항목을 지운다.
  - 클라: `NetworkEvents.dataReceived('fishing:player_parts')` → `FishingRodTipPos.setPlayerParts(...)` / `remove:1` → `removePlayerParts(uuid)`. 자기 uuid 패킷이면 `setLocalParts(bobber, hook, line)` 도 호출(접속 직후 낚시 UI 를 열지 않아도 내 찌·줄·바늘이 장착 외형). `ClientEvents.loggedOut` 에서 `clearPlayerParts()` + 로컬 파츠 기본값 복귀.
- **검증**: `audit_qa/run_all.py` **9/9 ALL PASS**(channels 0 real) · Rhino 하네스 `fishparts_sync_work/qa/test_parts_sync.js` **97 체크 / 0 실패**(접속·장착·UI 요청·캐스팅·퇴장 브로드캐스트 + 클라 수신 → setPlayerParts/removePlayerParts/setLocalParts/clearPlayerParts 종단) · `PlayerPartsTest`(Java 실클래스) **35 체크 / 0 실패** · `raks_mobs-1.0.0.jar` 재빌드(클래스 68 · 리소스 327 · 4,251,067B — 내용이 바뀐 클래스는 `FishingRodTipPos`·`FishingRodTipPos$1`·`FishingHookKitRenderer` 3개뿐).
- **실서버 미검증**: 다른 플레이어가 던진 찌의 찌·줄·바늘·LED 가 실제 화면에서 상대 장착 파츠로 보이는지(멀티 2인 인게임 확인 필요).

---

## 10) 2026-12-29 (1.5.70) — 장력 이동 패턴 엔진 v2 · 4파츠 개성 강화안

형락님 요청: `"낚시 미니게임 왼쪽시작하면서 처음에 애가 왼쪽으로 가는건지 그냥 안움직이는건지 좀 멈췄다가 오른쪽으로 가고하는데"` → `"아니 왼쪽 벽 시작하고"` · `"오른쪽으로 최고속도 꾹누르는거처럼 날라가고 하는 패턴도 있어야해"` · `"패턴을 다양하게 어렵게해보자"` · `"최고속도 95퍼까지 바꾸고"` · 시그니처 3종(질주→급정지→왼쪽 복귀 · 중간 급정지→왼쪽 페이크→우측 급발진 · 좌우 연속 급발진 셔틀) · `"너가 이것저것 어려운패턴도 개발해서해봐"` · `"낚시 미니게임 왼쪽끝이나 오른쪽끝에 애가 안멈춰있게 잘해봐"` · 4파츠 개성 강화안 `"어"`.

### 장력 이동 패턴 엔진 v2 (`Fishing_Shared_v1.js`)
- 기존 사인 3중 합(`sRawAt`)을 `patSeed` 기반 **결정론적 구간 스케줄**로 교체. 서버 `round` 와 클라 `params` 가 같은 `patSeed·patLevel·wallHalf·cursorV·timeLimit` 로 같은 스케줄을 계산한다(오차 0).
- **왼쪽 벽 시작 유지**: `t=0` 은 raw 0(왼쪽 벽) → `clampZone` 이 `halfEff` 로 붙여 박스 `[0, 2·halfEff]` · 커서 `x=0` 이 안에 있다. `startHold`(등급별 0.05~0.30초) 동안 멈췄다가 `startGlide` 로 오른쪽으로 부드럽게 출발(기존 감각 유지).
- **최고 속도 방향별 상한 엄수**: 모든 이동은 등가속 램프 사다리꼴 속도 프로파일(정속 피크 v, 거리가 짧으면 삼각형으로 자동 축소)이고 `v = frac × cursorV` 로 목표를 잡은 뒤 방향별 하드 캡으로 자른다 — 오른쪽(v>0, 올림) ≤ **0.90 × cursorV** · 왼쪽(v<0, 내림) ≤ **0.88 × cursorV**(2026-12-29 형락님 "내림 88퍼 올림 90퍼"). 잔파도(jitter)는 `amp = targetPeak / (ω + 1.5/rin)` 로 해석적 상한. 등급별 `cursorV`(0.50/0.52/0.52/0.48/0.42)와 `cursorAccel`(6.5/6.0/5.5/5.0/4.5)은 그대로.
- **끝벽 정체 금지**: `tensionHalf(round, mods)` 로 실제 포획 범위 반폭 `wallHalf` 를 재어 `round` 에 실어 보내고(서버 `makeTensionRound(grade.id, rng, mods)` → `sendRound.wallHalf` → 클라 `onRoundPacket.params.wallHalf`), 출발 이후의 모든 목표 위치를 `[wallHalf+0.03, 1−wallHalf−0.03]` 안에만 둔다 → 게임 도중 `clampZone` 이 끝벽에 닿는 일이 없다(장비 조합 base/mid/max 모두 벽 정체 0.000초).
- **패턴 12종(유영 glide + 특수 11종)**: `glide`(기본 유영) · `dash`(전력 질주 0.90~0.95) · `fakeout`(페이크 반전) · `jitter`(잔파도 떨림, 0.55~0.85) · `stopGo`(급정지 후 재가속) · `stair`(계단식 톡톡 3~5단, 0.52~0.82) · `breath`(느린 숨 고르기 후 0.93~0.95 기습) · `wave`(진폭 커지는 지그재그 파동 4~6각, 0.60~0.85) · `wallTap`(끝벽 2연속 페이크) · `dashStopReturn`(① 우측 질주→급정지→왼쪽 복귀) · `feintDash`(② 중간 급정지→왼쪽 페이크→우측 급발진) · `shuttle`(③ 좌우 연속 급발진 셔틀 2~3회).
- **등급별 난이도(`PAT_TUNE`)**: 일반은 유영 위주(6종 풀, dash 가끔) · 고급은 8종 풀 + dash 필수 · 희귀는 12종 풀 + dash/fakeout/stopGo 필수 + 시그니처 가끔 · 전설·신화는 시그니처 3종 + dash 를 **매 라운드 필수 포함**(시드로 순서 회전)하고 램프·정지·휴식이 짧아진다(holdScale 1.35→0.62, rest 0.34~0.72초→0.08~0.22초, dashRamp 0.18→0.055초, stopRamp 0.09→0.03초).
- 유지: `clampZone` · 완벽 포획 0.25초 유예 · 릴 소리 · `timeMiss=0/weatherMiss=0` · 입질 순간 미끼 소모 · `TENSION` 상수(`introMs 600 · startProgress 0.30 · substepMs 25 · stateIntervalMs 100 · cursorStart 0`).

### 4파츠 개성 강화안 (가격 300만 원 그대로)
| 파츠 | 특화 | T2 | T3 | T4 | T5 |
|---|---|---|---|---|---|
| 찌 `bobber` | 입질 대기 | 0.90 | 0.82 | 0.74 | 0.65 |
| 릴 `reel` | 충전 (+포획 범위) | 1.16 (×1.04) | 1.28 (×1.08) | 1.42 (×1.12) | 1.60 (×1.18) · T1 충전 ×1.05 |
| 낚싯줄 `line` | 감쇠 (+줄 끊김 방지) | 0.88 | 0.78 (1회) | 0.68 (2회) | 0.58 (3회) |
| 바늘 `hook` | 등급 가중 + 대어 치우침 | 희 1.15·전 1.10 / 0.85 | 희 1.25·전 1.22 / 0.76 | 희 1.35·전 1.38·신 1.50 / 0.68 | 희 1.50·전 1.60·신 1.85 / 0.60 |

- `summary` 문구는 새 수치와 100% 일치시켰다(예: `bobber_carbon` = `입질 대기 ×0.65`, `hook_titanium` = `희귀 ×1.50 · 전설 ×1.60 · 신화 ×1.85 · 치우침 ×0.60`).
- 검증: `verify_all.py`(200시드/등급 · 1ms 샘플) 최고 속도 0.9499~0.9500× · 시작 왼쪽 벽 100% · 결정론 오차 0 · 패턴 구조 전수 OK · 파츠 effects/summary 일치 · T5 합계 3,000,000원. `verify_walls.py`(base/mid/max 장비 × 5등급 × 60시드) 출발 후 벽 접촉 0회 · 벽 정체 최대 0.000초. `verify_packet.py` 서버↔클라 패킷 왕복 오차 0. `audit_qa/run_all.py` 9/9 ALL PASS.



---

## 11) 2026-12-30 — 물고기 53종 → 100종 확장 (신규 47종 · 1.5.79 기준)

형락님 요청 `"더 넣어서 100종 맞추자"` → 기존 53종(일반 10 · 고급 13 · 희귀 12 · 전설 10 · 신화 8)에 **신규 47종**을 더해 **정확히 100종**(일반 20 · 고급 25 · 희귀 23 · 전설 20 · 신화 12)으로 확장. `raks_mobs` 소스/jar는 병렬 작업과 겹치므로 **무변경**(아이템·2D 아이콘·도감·판매 모두 KubeJS 자산만으로 동작).

### 무엇이 바뀌었나
- `startup_scripts/Fishing_Shared_v1.js` — `FISH` 배열에 신규 47종 추가(기존 53종 라인·수치·순서 **그대로**, 등급 블록 끝에 덧붙임). 등급 가중치(`GRADES.weight` 70/25/3.5/1.3/0.2)·미끼·낚싯대·파츠·`FISHING` 상수 무변경.
- `assets/kubejs/textures/item/fish_*.png` 47장 추가(기존 53 + 신규 47 = 100장) · `assets/kubejs/models/item/fish_*.json` 47개 추가(기존과 같은 `item/generated · kubejs:item/fish_<base>`).
- 아이템 등록(`StartupEvents.registry('item')`)·한글 이름(`displayName`)·도감(`Codex_Shared` 어물 `fishEntries` — `F.FISH` 동적)·판매 탭·도감 완성 조건(`discoveredCount >= F.FISH.length`)은 전부 `FISH` 배열에서 자동으로 100종이 된다. **별도 하드코딩 없음**(`ko_kr.json` 은 어종 이름을 쓰지 않는다 — 기존 53종과 동일하게 `displayName`).
- `docs/fishing.md` 이 절만 추가.

### 신규 47종 구성 (모듈 미사용분 전부 + 2종)
- `hybrid_aquatic` 1.7.5 미사용 40종 전부: african_butterflyfish · argonaut · barreleye · blobfish · blowfish · boxfish · cichlid · clam · crayfish · damselfish · danio · discus · dragonfish · flashlight_fish · gourami · hagfish · halibut · herring · john_dory · koi · mussel · needlefish · opah · oyster · parrotfish · pearlfish · pleco · ratfish · sheepshead_wrasse · shrimp · snailfish · squirrelfish · starfish · stingray · stonefish · surgeonfish · tetra · tiger_barb · trevally · triggerfish.
- `aquamirae` 미사용 2종: `spinefish`(가시고기) · `void_squid`(공허 오징어).
- `naturalist` 미사용 3종: `crab_red`(붉은 게) · `crab_blue`(푸른 게) · `crab_orange`(주황 게).
- 추가 2종(심해 전설·신화급, 모드 실제 모델 보유): `frilled_shark`(주름상어 · HA) · `vampire_squid`(흡혈오징어 · HA).

### 신규 47종 표 (등급 · 서식 · 크기(cm) · cond · basePrice · 등급 상한가 · 평균 기대 판매가)
| 등급 | ID | 이름 | 영문 | 서식 | 크기 | cond | basePrice | 상한가 | 기대 판매가 |
|---|---|---|---|---|---|---|---|---|---|
| 일반 | `kubejs:fish_clam` | 대합 | Clam | sea | 5–12 | 0.03 | 344 | 344 | 250 |
| 일반 | `kubejs:fish_damselfish` | 자리돔 | Damselfish | day_sea | 5–12 | 0.02 | 354 | 354 | 254 |
| 일반 | `kubejs:fish_danio` | 다니오 | Danio | river | 4–10 | 0.022 | 318 | 318 | 228 |
| 일반 | `kubejs:fish_mussel` | 홍합 | Mussel | sea | 5–11 | 0.026 | 334 | 334 | 241 |
| 일반 | `kubejs:fish_oyster` | 굴 | Oyster | sea | 6–14 | 0.024 | 344 | 344 | 252 |
| 일반 | `kubejs:fish_starfish` | 불가사리 | Starfish | sea | 10–25 | 0.01 | 324 | 324 | 239 |
| 일반 | `kubejs:fish_pleco` | 플레코 | Pleco | river | 15–45 | 0.012 | 348 | 348 | 256 |
| 일반 | `kubejs:fish_crab_red` | 붉은 게 | Red Crab | sea | 5–12 | 0.032 | 344 | 344 | 251 |
| 일반 | `kubejs:fish_crab_blue` | 푸른 게 | Blue Crab | sea | 5–12 | 0.032 | 344 | 344 | 251 |
| 일반 | `kubejs:fish_crab_orange` | 주황 게 | Orange Crab | sea | 5–12 | 0.032 | 344 | 344 | 251 |
| 고급 | `kubejs:fish_crayfish` | 가재 | Crayfish | night_river | 6–15 | 0.016 | 975 | 1,121 | 815 |
| 고급 | `kubejs:fish_herring` | 청어 | Herring | sea | 20–35 | 0.0085 | 1,000 | 1,150 | 859 |
| 고급 | `kubejs:fish_shrimp` | 보리새우 | Shrimp | night_sea | 8–18 | 0.01 | 990 | 1,138 | 829 |
| 고급 | `kubejs:fish_tiger_barb` | 호랑이바브 | Tiger Barb | river | 4–10 | 0.02 | 975 | 1,121 | 798 |
| 고급 | `kubejs:fish_cichlid` | 시클리드 | Cichlid | river | 10–30 | 0.02 | 985 | 1,133 | 834 |
| 고급 | `kubejs:fish_tetra` | 테트라 | Tetra | river | 4–9 | 0.035 | 975 | 1,121 | 799 |
| 고급 | `kubejs:fish_african_butterflyfish` | 아프리카나비고기 | African Butterflyfish | day_river | 8–15 | 0.015 | 975 | 1,121 | 822 |
| 고급 | `kubejs:fish_blowfish` | 가시복 | Blowfish | sea | 10–30 | 0.03 | 990 | 1,138 | 838 |
| 고급 | `kubejs:fish_boxfish` | 상자복 | Boxfish | clear_sea | 8–25 | 0.028 | 990 | 1,138 | 837 |
| 고급 | `kubejs:fish_gourami` | 구라미 | Gourami | river | 10–25 | 0.02 | 975 | 1,121 | 829 |
| 고급 | `kubejs:fish_needlefish` | 학꽁치 | Needlefish | day_sea | 20–60 | 0.0025 | 990 | 1,138 | 838 |
| 고급 | `kubejs:fish_surgeonfish` | 양쥐돔 | Surgeonfish | clear_sea | 12–30 | 0.022 | 990 | 1,138 | 841 |
| 희귀 | `kubejs:fish_argonaut` | 조개낙지 | Argonaut | sea | 10–25 | 0.012 | 2,580 | 3,483 | 2,573 |
| 희귀 | `kubejs:fish_barreleye` | 통안어 | Barreleye | night_sea | 10–20 | 0.012 | 2,850 | 3,848 | 2,854 |
| 희귀 | `kubejs:fish_blobfish` | 블롭피쉬 | Blobfish | night_sea | 20–50 | 0.026 | 2,750 | 3,713 | 2,744 |
| 희귀 | `kubejs:fish_discus` | 디스커스 | Discus | rain_river | 12–25 | 0.03 | 2,440 | 3,294 | 2,445 |
| 희귀 | `kubejs:fish_flashlight_fish` | 발광어 | Flashlight Fish | night_sea | 8–20 | 0.014 | 2,850 | 3,848 | 2,822 |
| 희귀 | `kubejs:fish_john_dory` | 달고기 | John Dory | sea | 30–70 | 0.016 | 2,580 | 3,483 | 2,579 |
| 희귀 | `kubejs:fish_stonefish` | 스톤피쉬 | Stonefish | sea | 20–40 | 0.032 | 2,580 | 3,483 | 2,591 |
| 희귀 | `kubejs:fish_pearlfish` | 첨치 | Pearlfish | night_sea | 15–40 | 0.003 | 2,850 | 3,848 | 2,832 |
| 희귀 | `kubejs:fish_spinefish` | 가시고기 | Spinefish | night_river | 8–18 | 0.012 | 2,880 | 3,888 | 2,848 |
| 희귀 | `kubejs:fish_squirrelfish` | 얼게돔 | Squirrelfish | night_sea | 20–40 | 0.018 | 2,850 | 3,848 | 2,861 |
| 희귀 | `kubejs:fish_triggerfish` | 쥐치 | Triggerfish | sea | 20–45 | 0.018 | 2,580 | 3,483 | 2,582 |
| 전설 | `kubejs:fish_opah` | 붉평치 | Opah | sea | 100–200 | 0.012 | 14,100 | 23,970 | 17,830 |
| 전설 | `kubejs:fish_halibut` | 넙치 | Halibut | sea | 80–220 | 0.008 | 14,100 | 23,970 | 17,679 |
| 전설 | `kubejs:fish_trevally` | 잿방어 | Trevally | sea | 60–160 | 0.012 | 14,100 | 23,970 | 17,691 |
| 전설 | `kubejs:fish_parrotfish` | 비늘돔 | Parrotfish | clear_sea | 40–100 | 0.014 | 14,100 | 23,970 | 17,719 |
| 전설 | `kubejs:fish_koi` | 무늬잉어 | Koi | rain_river | 40–110 | 0.017 | 10,000 | 17,000 | 12,538 |
| 전설 | `kubejs:fish_ratfish` | 은상어 | Ratfish | night_sea | 40–100 | 0.008 | 13,950 | 23,715 | 17,531 |
| 전설 | `kubejs:fish_snailfish` | 꼼치 | Snailfish | night_sea | 30–80 | 0.006 | 13,950 | 23,715 | 17,503 |
| 전설 | `kubejs:fish_stingray` | 가오리 | Stingray | sea | 80–250 | 0.006 | 14,100 | 23,970 | 17,631 |
| 전설 | `kubejs:fish_hagfish` | 먹장어 | Hagfish | night_sea | 40–120 | 0.0025 | 13,950 | 23,715 | 17,458 |
| 전설 | `kubejs:fish_sheepshead_wrasse` | 양놀래기 | Sheepshead Wrasse | sea | 30–90 | 0.015 | 14,100 | 23,970 | 17,646 |
| 신화 | `kubejs:fish_void_squid` | 공허 오징어 | Void Squid | night_sea | 100–250 | 0.0045 | 55,300 | 120,000(상한) | 89,936 |
| 신화 | `kubejs:fish_vampire_squid` | 흡혈오징어 | Vampire Squid | night_sea | 50–120 | 0.006 | 55,300 | 120,000(상한) | 90,027 |
| 신화 | `kubejs:fish_dragonfish` | 용고기 | Dragonfish | night_sea | 30–80 | 0.006 | 55,300 | 120,000(상한) | 89,794 |
| 신화 | `kubejs:fish_frilled_shark` | 주름상어 | Frilled Shark | sea | 100–300 | 0.006 | 55,300 | 120,000(상한) | 89,563 |

- `weightMin · weightMax` 는 기존 53종과 같은 식(길이-무게 `W(kg)=cond×L(cm)³/1000`, 최소 살집 0.88 · 최대 1.12)으로 계산해 표에 넣었다. 서식 코드는 기존 `HABITAT_SPEC` 19종만 사용(새 서식 없음).
- 설계 원칙: 신규 전설·신화는 **바다 계열 서식만**(기존에 비어 있던 '강·맑음 전설' 풀을 새로 열지 않는다 → 등급 확률 분포 그대로). `koi`(무늬잉어)는 기존 '황금 잉어'(비 오는 강 전설)와 같은 서식·같은 가격대(EV 12,538)로 넣어 그 풀의 기대값을 유지. 각 등급의 신규종 basePrice 는 기존 동일 등급의 서식별 기대 판매가에 맞춰 역산했고, 아래 시뮬로 재조정.

### 아이콘·텍스처 출처 (모드 원본 도트 재사용)
- **40종(hybrid_aquatic 38 + koi·argonaut 포함)**: 모드 jar의 **공식 16×16 아이템 스프라이트**(`assets/hybrid_aquatic/textures/item/<name>.png`)를 64×64 NEAREST ×4 확대 + 1px 다크 아웃라인(`polish`) — 기존 아이콘과 같은 64×64 RGBA 도트.
- **렌더 3종**: `fish_starfish`(HA `critter/starfish/starfish` geo + `starfish_medium.png` 정투영 3/4 → 흰 텍스처를 산호빛으로 틴트) · `fish_frilled_shark` · `fish_vampire_squid`(HA 공식 geo 모델을 GeoProbe 실로더 UV 변환 후 정투영 렌더, 64×64 · 아웃라인) — 아이템 스프라이트가 없는 2종 + 3D 도트가 더 나은 불가사리.
- **5종**: `spinefish`·`void_squid`(aquamirae 공식 아이템 텍스처 16×16) · `crab_red/blue/orange`(naturalist 공식 아이템 텍스처 16×16) → 같은 방식으로 64×64 ×4 확대 + 아웃라인.
- 47장 전부 `64×64 RGBA` · 투명 배경 · 1px 외곽 여백 확인. 아이콘 작업 폴더 `/workspace/fish100_work/icons/final/`(+ `final_sheet47.png`), 스크립트 `icons/import_icons.py · uv_convert.py · render_icons.py`.

### 3D 모델(raks_mobs) 호환 — 수정 없음
- `raks_mobs` 의 `FishItems.known(base)` = `SIZE` 표(기존 53종 + `fish_` 접두어)에 없는 base 는 `Fish3DRenderer` 가 **3D 모델을 그리지 않고 기본 2D 아이템으로 표시**한다(그리기·자랑 포즈·머리 위 표시 모두 `known(base)` 가드로 skip, 크래시 없음). 낚싯대(10종)·찌·바늘·줄 렌더는 base 와 무관하게 그대로.
- 즉 신규 47종은 **손에 들면 2D 아이콘**(3D 물고기 모델 없음) · 낚시 미니게임·크기/무게·판매·도감은 정상. `raks_mobs` 소스/jar 무변경.
- 추후 3D 모델을 붙이려면 `raks_mobs` 의 `FishItems.SIZE`·`BOTTOM` + `geo/entity/fish_<base>.geo.json`·텍스처·애니메이션 추가가 필요(이번 작업 범위 밖).

### 밸런스 검증 (기존 1.5.79 = 53종 vs 100종 · quickjs 실 스크립트 · 40만 회 × 8서식 균등)
- 등급 가중치·확률: 미끼 없음 `일반 68.99 · 고급 25.39 · 희귀 4.17 · 전설 1.22 · 신화 0.235%`, 용왕 떡밥 `13.00 · 43.47 · 25.73 · 10.42 · 7.38%` — **53종/100종 완전 동일**(등급 추첨은 등급 단위 가중치, 서식 빈 풀 없음).
- 회당 기대 판매가: 미끼 없음 **881.4 → 882.9원 (+0.17%)** · 용왕 떡밥 **10,600.7 → 10,590.4원 (−0.10%)**.
- **용왕의 떡밥 16회 기대 수익: 169,612 → 169,446원 (−0.10%)** · 16회 기대 마리수 동일(일반 2.08 · 고급 6.96 · 희귀 4.12 · 전설 1.67 · 신화 1.18).
- 등급별 평균 판매가 최대 변화 **+1.10%(고급)** · 용왕 16회 등급별 기대 수익 최대 변화 **+1.11%** · 8서식별 회당 기대 수익 최대 변화 미끼 **+0.80%** · 용왕 **+0.36%** — 전부 ±3% 이내.
- 참고: 등급×서식 40칸 중 ±3% 초과 셀 1개 — `희귀 / 강·밤·비 −3.7%`(그 서식의 희귀 풀이 3종→5종, 전체 기대 수익 영향 +0.0x%). 상세 표 `fish100_work/out/cand_sim.json`, 비교 `qa/compare.py`, 검증 `qa/verify.py`.

### QA 결과 (2026-12-30)
- `audit_qa/run_all.py` (`KJ_PACK=fish100_work/repo/pack/kubejs`): **9/9 ALL PASS** (Rhino parse · 재선언 · 블록 스코프 · 린트 · 이벤트 · ID · 채널 · 로드 스모크 client 134/server 160 파일 0 fail).
- `fish100_work/qa/verify.py` (quickjs 실 스크립트 + 파일 검사): **33/33 PASS** — FISH 100 · 고유 id/한글 이름/base 100 · 등급 20/25/23/20/12 · `StartupEvents` 아이템 등록 fish_* 100(로그 `물고기 100/100`) · 도감 어물 100 · 기존 53종 필드·소스 라인 100% 무변경 · 텍스처 64×64 RGBA 100/100 · 모델 JSON 100/100 · 등급 가중 합 100.0 · 밸런스 지표 전부 ±3% 이내.
- 시뮬레이션: `fish100_work/qa/sim.py`(40만 회 × 8서식, 실제 `pickGrade/pickFish/habitatWeight/rollCatch/priceOf`) · 비교 `compare.py`.

### 실서버 인게임 미검증 항목
- 신규 47종 아이콘의 인게임 렌더(인벤토리·손·도감·판매 탭)와 `displayName` 표시(서버 재시작 후 로드 — `Fishing_Shared_v1.js` 는 startup 이라 **재시작 필요**).
- 신규 47종 낚시 성공 시 2D 아이콘으로 정상 표시되고 3D 렌더/자랑 포즈에서 오류·빈손 없음(`FishItems.known` 가드).
- 신규 어종의 서식·크기·무게 분포 체감(표 수치는 시뮬 검증, 실플레이 미검증).
