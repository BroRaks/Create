# ⚔️ RRPG Lv.25 / Lv.30 직업 방어구 32종 + Lv.10~30 신규 무기 19종 (Epic Fight 기반 · 2027-01-01)

형락님 선택 **`1번` + `2번`** 통합 작업 · **`[바로 main 반영]`** · **"2번 무기들은 epic Fight 기반으로 제작해야해 기존에 만든거도 수정해버려"**.
`BroRaks/Create` `origin/main` 반영분. **릴리즈 태그·`PATCH_NOTES.txt`·`raks_mobs-1.0.0.jar` 변경 없음.**

- 방어구: 4직업 × Lv.25/Lv.30 × 4부위 = **32종** 추가 → 방어구 총 **100종** (Lv.1 공용 4 + 직업 6티어 96).
- 무기: 신규 **19종**(전사 5 · 도적 4 · 궁수 5 · 법사 5) → 직업 무기 총 **24종**(Lv.5 기본 4 + 도적 Lv.10 초승달 쌍단검 1 + 신규 19).
- 모험 상점 `RS-A`: 무기 24 · 방어구 100 · 잡화 12 = **136종** (탭별 전사 34 · 도적 34 · 궁수 34 · 법사 34 · 잡화 12).
- **Epic Fight 기반**: 24종 전부 `pack/kubejs/data/kubejs/capabilities/weapons/<id>.json` 등록(기존 5종도 모두 등록/수정).
- 방어력 곡선 `def / (def + 50)` 100% 연속 · `%` 표기 통일(`%p` 0건) · 새 PNG 51장 `8-bit RGBA · rgb<4 0픽셀`.

---

## 1. 방어구 Lv.25 / Lv.30 — 32종 (RpgJob_Shared v7)

방어력 표 `RpgJob_Shared_v1.js` 의 `TIER_DEFS` 에 `lv25` · `lv30` 두 티어를 더했다(이름 · 내구도 700/800 · 등급 `epic` · 필요 레벨 25/30).
`RpgGearStats.pieceDefense` · `RpgJob_Server.setBonusOf`(`tiers = ['lv10','lv15','lv20','lv25','lv30']`) · `RpgDetail.baseline`(30→lv30 · 25→lv25) · `RpgShop` 가 전부 같은 표를 읽는다.

| 직업 | 티어 | 세트 이름 | 방어력 `[투구, 갑옷, 바지, 신발]` | 합계 | 피해 감소 `def/(def+50)` |
|---|---|---|---|---|---|
| 전사 | Lv.25 | **수호성자** | `[13, 19, 16, 11]` | **59** | **54.1%** |
| 전사 | Lv.30 | **용기사** | `[16, 24, 20, 14]` | **74** | **59.7%** |
| 도적 | Lv.25 | **유령 칼날** | `[9, 14, 11, 8]` | **42** | **45.7%** |
| 도적 | Lv.30 | **심연 그림자** | `[12, 18, 14, 10]` | **54** | **51.9%** |
| 궁수 | Lv.25 | **천공 명사수** | `[10, 16, 13, 9]` | **48** | **49.0%** |
| 궁수 | Lv.30 | **성운 사수** | `[13, 20, 16, 11]` | **60** | **54.5%** |
| 법사 | Lv.25 | **아크메이지** | `[8, 13, 10, 7]` | **38** | **43.2%** |
| 법사 | Lv.30 | **천체 대현자** | `[10, 16, 13, 9]` | **48** | **49.0%** |

### 2세트 / 4세트 효과 (`%` 통일 · 4세트는 p4 추가분만 = 2세트+4세트 중첩)

| 직업 | 티어 | 2세트 | 4세트 |
|---|---|---|---|
| 전사 | Lv.25 | 최대 체력 +14 | 받는 피해 -12% · 근접 피해 +13% |
| 전사 | Lv.30 | 최대 체력 +18 | 받는 피해 -15% · 근접 피해 +16% |
| 도적 | Lv.25 | 최대 체력 +6 · 치명타 확률 +9% · 이동속도 +10% | 치명타 데미지 +32% · 백어택 피해 +16% |
| 도적 | Lv.30 | 최대 체력 +8 · 치명타 확률 +11% · 이동속도 +12% | 치명타 데미지 +40% · 백어택 피해 +20% |
| 궁수 | Lv.25 | 최대 체력 +8 · 치명타 확률 +9% · 원거리 피해 +18% | 공격속도 +17% · 치명타 데미지 +26% |
| 궁수 | Lv.30 | 최대 체력 +10 · 치명타 확률 +11% · 원거리 피해 +22% | 공격속도 +20% · 치명타 데미지 +32% |
| 법사 | Lv.25 | 최대 체력 +6 · 마나 회복 +2.5/초 · 최대 마나 +65 | 스킬 피해 +21% · 스킬 쿨타임 감소 -10% |
| 법사 | Lv.30 | 최대 체력 +8 · 마나 회복 +3/초 · 최대 마나 +80 | 스킬 피해 +26% · 스킬 쿨타임 감소 -12% |

### 상점 가격표 (새 방어 수치 `def` 기준 · `ARMOR_PRICE_LV25_BY_DEF` · `ARMOR_PRICE_LV30_BY_DEF`)

- **Lv.25**: `7→150,000 · 8→180,000 · 9→200,000 · 10→220,000 · 11→240,000 · 13→290,000 · 14→310,000 · 16→350,000 · 19→420,000`
- **Lv.30**: `9→270,000 · 10→300,000 · 11→330,000 · 12→360,000 · 13→390,000 · 14→420,000 · 16→480,000 · 18→540,000 · 20→600,000 · 24→720,000`
- 예: 전사 Lv.25 풀세트 290k+420k+350k+240k, Lv.30 풀세트 480k+720k+600k+420k. Lv.1~20 가격·등급은 개편 전 그대로.

### 이름 · ID · 아이콘
- ID: `kubejs:lv25_<job>_<helmet|chestplate|leggings|boots>` · `kubejs:lv30_<job>_<부위>`
- ko: 수호성자/용기사(투구·갑옷·바지·신발) · 유령 칼날/심연 그림자(두건·가죽갑옷·바지·신발) · 천공 명사수/성운 사수(모자·코트·바지·신발) · 아크메이지/천체 대현자(모자·로브·바지·신발)
- en: Guardian Saint / Dragon Knight · Phantom Blade / Abyssal Shade · Sky Marksman / Nebula Archer · Archmage / Celestial High Sage
- 아이콘 32장(16×16 임시 아이콘 · `lv20armor_qa/make_lv20_icons.py` 템플릿 재사용 · Lv.25 미스릴 블루 `#A9C6FF/#5B7CC9` · Lv.30 제왕의 홍금 `#FF9B6A/#B4532A`), 모델 `item/generated`, lang ko/en.
- **투명 픽셀 RGB 도 4 이상**(`(8,9,12,0)`) — 전수 `rgb<4` 검사 0.

---

## 2. 무기 24종 — Epic Fight 기반 (RpgCustomWeapons v? · RpgWeapon v5)

### 2-1. Epic Fight `capabilities/weapons` 데이터팩 (경로·스키마 검증)

Epic Fight 21.18.0 jar 에서 확인한 실제 경로는 `data/<namespace>/capabilities/weapons/<item_path>.json` —
우리 무기는 `pack/kubejs/data/kubejs/capabilities/weapons/<id>.json` 이다(기존 `novice_wooden_sword.json` 과 같은 자리).
jar 의 `yesman/epicfight/api/data/reloader/ItemCapabilityReloadListener` 가 읽는 최상위 키는 `type` · `attributes` · `hit_particle` · `hit_sound`,
속성 그룹은 `common` · `one_hand` · `two_hand`, 속성 키는 `impact` · `max_strikes` · `armor_negation` · `damage_bonus` · `speed_bonus`(jar 데이터팩 예제는 앞 3개만 사용).
이번 24종은 **RRPG `ATTACK_DAMAGE`/`ATTACK_SPEED` 덮어쓰기와 이중 계산되지 않도록 `damage_bonus`·`speed_bonus` 는 쓰지 않고** `impact` · `max_strikes` · `armor_negation` 만 적었다.

| EF 카테고리 | 출처 | 쓰는 무기 | 그룹 |
|---|---|---|---|
| `epicfight:greatsword` | EF 기본 | 전사 Lv.5 기본검 · Lv.15/Lv.25/Lv.30 대검 | `common` |
| `epicfight:longsword` | EF 기본 | 전사 Lv.10 대검 | `common` |
| `epicfight:spear` | EF 기본 | 전사 Lv.20 미늘창 | `one_hand` + `two_hand` |
| `epicfight:dagger` | EF 기본 | 도적 단검 6종(기본·초승달·Lv.15/20/25/30) | `one_hand` + `two_hand` |
| `epicfight:bow` | EF 기본 | 궁수 활 6종(기본·Lv.10/15/20/25/30) | `common` |
| `wom:staff` | Weapons of Miracles 2.0.178 | 법사 지팡이 6종(기본·Lv.10/15/20/25/30) | `two_hand` |

> **법사 지팡이 = `wom:staff`** — EF 기본 카테고리에는 지팡이가 없고, 팩에 함께 들어 있는 WOM 이 등록한 지팡이 전용 카테고리(3연타 STAFF_AUTO 무브셋 · STAFF_IDLE/RUN 자세 · 스태프 충돌체)를 그대로 쓴다(WOM `diamond_staff` 등과 같은 스키마).
> WOM 이 없는 환경이면 EF 가 "알 수 없는 무기 타입" 으로 capability 만 무시하고 아이템 자체는 그대로 동작한다.
> **전사 신규 5종은 모두 중량급(대검 계열)** — 1.5회/초 한손검과 0.86회/초 대검을 같은 계단에 섞으면 공격력·DPS 단조 증가가 깨지므로, 공속 구간을 0.86~0.95 로 유지해 공격력·DPS 가 함께 오르게 했다. Lv.20 미늘창은 EF `spear` 무브셋(사거리)을 쓰되 RRPG 무기군은 대검(`kind: greatsword`, `RpgWarriorStyle` 키워드 `halberd`)이다.

### 2-2. 무기 24종 표 (EF 카테고리 · 공격력 · 공속 · 필요 레벨 · 가격 · impact/max_strikes/armor_negation)

**전사**

| Lv | ID | 이름 | EF type | kind | atk | 공속 | impact / max_strikes / armor_negation | 가격 |
|---|---|---|---|---|---|---|---|---|
| 5 | `warrior_sword` | 전사 검 (기본) | greatsword | greatsword* | 3.4 | 0.90 | 2.8 / 4 / 10% | 10,000 |
| 10 | `lv10_warrior_greatsword` | 강철 파수꾼의 대검 | longsword | greatsword | 5.2 | 0.95 | 2.6 / 3 / 10% | 150,000 |
| 15 | `lv15_warrior_greatsword` | 철벽 근위의 대검 | greatsword | greatsword | 6.8 | 0.86 | 3.4 / 4 / 15% | 500,000 |
| 20 | `lv20_warrior_halberd` | 성전의 미늘창 | spear | greatsword | 8.2 | 0.92 | 2H 2.2 / 3 / 20% · 1H 2.4 / 1 / 20% | 750,000 |
| 25 | `lv25_warrior_greatsword` | 수호성자의 대검 | greatsword | greatsword | 10.2 | 0.88 | 3.8 / 4 / 20% | 1,100,000 |
| 30 | `lv30_warrior_greatsword` | 용기사의 대검 | greatsword | greatsword | 12.4 | 0.92 | 4.2 / 5 / 25% | 1,600,000 |

**도적** (`epicfight:dagger` · 1H `max_strikes 0` · 2H `max_strikes 1~2`)

| Lv | ID | 이름 | atk | 공속 | impact / 2H max_strikes / armor_negation | 가격 |
|---|---|---|---|---|---|---|
| 5 | `rogue_dagger` | 도적 단검 (기본) | 2.0 | 2.50 | 0.5 / 1 / 10% | 10,000 |
| 10 | `crescent_twin_daggers` | 초승달 쌍단검 | 4.4 | 2.30 | 0.7 / 1 / 10% | 150,000 |
| 15 | `lv15_rogue_dagger` | 검은달의 비수 | 6.0 | 2.25 | 0.9 / 1 / 12% | 500,000 |
| 20 | `lv20_rogue_dagger` | 밤그림자의 비수 | 7.6 | 2.30 | 1.0 / 1 / 15% | 750,000 |
| 25 | `lv25_rogue_dagger` | 유령 칼날의 비수 | 9.4 | 2.35 | 1.1 / 2 / 18% | 1,100,000 |
| 30 | `lv30_rogue_dagger` | 심연 그림자의 비수 | 11.4 | 2.40 | 1.2 / 2 / 22% | 1,600,000 |

**궁수** (`epicfight:bow` · `common { impact }` · RpgBowSpeed 등록 · `kind bow` = 진짜 BowItem)

| Lv | ID | 이름 | 원거리 atk | 연사(baseMs · 초당) | 스타일 | impact | 가격 |
|---|---|---|---|---|---|---|---|
| 5 | `archer_bow` | 궁수 활 (기본) | 2.0 | 500ms · 2.00발 | 표준 | 0.6 | 10,000 |
| 10 | `lv10_archer_bow` | 숲의 사냥꾼 단궁 | 4.4 | 480ms · 2.08발 | shortbow | 0.7 | 150,000 |
| 15 | `lv15_archer_bow` | 폭풍 명사수 장궁 | 5.8 | 500ms · 2.00발 | longbow | 0.8 | 500,000 |
| 20 | `lv20_archer_bow` | 마녀사냥꾼 단궁 | 7.4 | 470ms · 2.13발 | shortbow | 0.9 | 750,000 |
| 25 | `lv25_archer_bow` | 천공 명사수 장궁 | 9.2 | 490ms · 2.04발 | longbow | 1.0 | 1,100,000 |
| 30 | `lv30_archer_bow` | 성운 사수 장궁 | 11.2 | 460ms · 2.17발 | longbow | 1.1 | 1,600,000 |

**법사** (`wom:staff` · `two_hand { impact, max_strikes }` · RpgMageCast 지팡이 등록 · 원소 = 캐스팅 마법탄)

| Lv | ID | 이름 | atk | 공속 | 원소 | 등급(캐스팅 단축) | impact / max_strikes | 가격 |
|---|---|---|---|---|---|---|---|---|
| 5 | `mage_staff` | 법사 지팡이 (기본) | 1.0 | 1.40 | arcane | common (0) | 2.0 / 2 | 10,000 |
| 10 | `lv10_mage_staff` | 별의 학도 지팡이 | 2.4 | 1.40 | wind (바람) | rare (-70ms) | 2.4 / 2 | 150,000 |
| 15 | `lv15_mage_staff` | 신비의 현자 지팡이 | 3.6 | 1.40 | ice (얼음) | epic (-100ms) | 2.8 / 3 | 500,000 |
| 20 | `lv20_mage_staff` | 성운 대법관 지팡이 | 4.8 | 1.45 | thunder (번개) | epic (-100ms) | 3.2 / 3 | 750,000 |
| 25 | `lv25_mage_staff` | 아크메이지 지팡이 | 6.2 | 1.45 | fire (불) | epic (-100ms) | 3.6 / 4 | 1,100,000 |
| 30 | `lv30_mage_staff` | 천체 대현자 지팡이 | 8.0 | 1.50 | sky (천공) | epic (-100ms) | 4.0 / 4 | 1,600,000 |

\* Lv.5 기본검의 상점 `kind` 는 기존 값(`sword`) 그대로 두고 `RpgGearStats.attackClassOf` 가 `greatsword`(공속 구간 0.80~0.95)로 분류한다. 신규 무기의 `kind` 는 `greatsword` · `dagger` · `bow` · `staff`.

### 2-3. 성장 곡선 · 가격 · 연동

- **필요 레벨**: `RpgCustomWeapons.WEAPONS[].reqLevel`(10/15/20/25/30)이 우선(없으면 등급표 — 초승달 쌍단검 10). `RpgWeapon.REQ_LEVEL` · `RpgShop` 무기 `reqLevel`/`badge`·`RpgWeapon.restrictionOfStack` 이 같은 값을 본다.
  - `RpgShop_Shared` 는 `RpgWeapon` 보다 먼저 로드되므로 `buildWeapons` 가 항목의 `reqLevel` 을 직접 읽는다.
- **공격력·DPS 단조 증가** (직업 보정 + 레벨 곡선 포함 실효 DPS):
  - 전사 3.4→5.2→6.8→8.2→10.2→12.4 (공속 0.95~0.86) · 도적 2.0→4.4→6.0→7.6→9.4→11.4 (2.5→2.4) · 궁수 2.0→4.4→5.8→7.4→9.2→11.2 (연사 480~460ms) · 법사 1.0→2.4→3.6→4.8→6.2→8.0 (1.40~1.50).
  - 방어 개편 `def/(def+50)` 로 몹·보스가 단단해진 만큼 티어마다 공격력을 올렸다.
- **무기 가격**: `WEAPON_PRICE_BY_LEVEL` 에 `'20': 750000 · '25': 1100000 · '30': 1600000` 추가(10=150,000 · 15=500,000 유지, 기본 무기 10,000 유지).
- **자세**: 전사 `RpgWarriorStyle` 키워드 `greatsword`/`halberd` → 대검 자세. 궁수 `RpgArcherStyle` — Lv.10·Lv.20 단궁을 `SHORTBOW_IDS`, Lv.15·Lv.25·Lv.30 장궁을 `LONGBOW_IDS` 에 넣어 전직 전에도 단궁/장궁 자세를 고를 수 있다. 법사는 `RpgMageCast.STAFFS`+`RpgMageStyle`(kind staff → 지팡이 트리).
- **JEI 숨김**: `RpgCustomWeapons_Client_v1.js` 가 `RpgJob.JOBS[].weapon` + `RpgCustomWeapons.allIds()` + 초보자 나무검을 표에서 자동으로 모아 25종을 숨긴다(손 목록 없음).
- **상점 페이지네이션**: 방어구 7줄(Lv.1 + 6티어)에 더해 직업 무기 6종을 4종씩 2줄(`weaponRowsOf`)로 나눠 한 탭 최대 9줄이 된다 → `RpgShop_Client` 가 **한 페이지 6줄(카드 높이 91 · 줄 간격 8)** 로 나누고 그리드 아래 `◀ 이전 · 페이지 n / m · 다음 ▶` 칩과 마우스 휠로 페이지를 넘긴다(탭/서브/부위 변경 시 1페이지로, 페이지를 넘기면 그 페이지 첫 카드를 선택). 6줄 이하인 필터(무기만 보기 = 2줄)는 페이지 바 없이 기존처럼 큰 카드.

### 2-4. 파일 · 에셋

- `startup_scripts/RpgCustomWeapons_Shared_v1.js` — `WEAPONS` 20종(초승달 + 신규 19) · `reqLevel` 필드 · `KIND_LABEL` 에 sword/greatsword/longsword/spear.
- `startup_scripts/RpgWeapon_Shared_v1.js` v5 — `REQ_LEVEL` 이 `reqLevel` 우선.
- `startup_scripts/RpgGearStats_Shared_v1.js` v6 — `attackClassOf` 신규 kind 매핑 · 헤더 방어력 표 Lv.25/30 추가.
- `startup_scripts/RpgShop_Shared_v1.js` v3 — 카탈로그 136종 · 가격표 · `weaponRowsOf`/`WEAPON_ROW_MAX` 4 · rarity `lv25/lv30 = epic`.
- `startup_scripts/RpgBowSpeed_Shared_v1.js` v3 — 활 5종 `baseMs 480/500/470/490/460`.
- `startup_scripts/RpgArcherStyle_Shared_v1.js` — `SHORTBOW_IDS` lv10·lv20 · `LONGBOW_IDS` lv15·lv25·lv30.
- `startup_scripts/RpgMageCast_Shared_v1.js` — `STAFFS` 5종 · `STAFF_IDS` 6종.
- `startup_scripts/RpgJob_Shared_v1.js` v7 · `RpgDetail_Shared_v1.js` · `server_scripts/RpgJob_Server_v1.js` — 방어구 Lv.25/30.
- `client_scripts/RpgShop_Client_v1.js` — 페이지네이션(`GRID_ROWS_PER_PAGE 6` · `PAGE_Y 843` · `drawPageBar` · `mouseScrolled` · `CLI.pageInfo`) · 서브바 문구(`방어구 28종 · Lv.1 공용 + 직업 Lv.5~30` · `무기 6 + 방어구 28 = 34종`).
- `client_scripts/RpgCustomWeapons_Client_v1.js` — JEI 숨김 자동 25종.
- `data/kubejs/capabilities/weapons/*.json` — 24종(기존 `novice_wooden_sword.json` 유지 → 폴더 25파일).
- `assets/kubejs/textures/item/*.png` 신규 19(무기 64×64) + 32(방어구 16×16) · `models/item/*.json` 19(활은 `_pulling_0/1/2` 모델 3개 포함) + 32 · `lang/ko_kr.json`·`en_us.json` 51키씩.
- 무기 아이콘은 세로로 그린 무기를 45° 회전해 만든 임시 픽셀아트(대검·미늘창·단검·활·지팡이 · 4배 슈퍼샘플 · 알파 0/255 정리 · 투명 픽셀 RGB 도 4 이상).

---

## 3. QA (2027-01-01)

- **`ef_weapons_qa/run_qa.py`** — **892 checks ALL PASS**
  - EF jar 예제 66개에서 뽑은 타입 15 · 그룹(`common/one_hand/two_hand`) · 키(`impact/max_strikes/armor_negation` — 로더 코드가 `damage_bonus`·`speed_bonus` 도 읽음 확인) · WOM `wom:staff`(`two_hand` 전용) 확인.
  - 데이터팩 25파일(대상 24 + 초보자 나무검) 파싱 0 오류 · 타입/그룹/키/범위·정수 · 무기별 기대 EF 카테고리 100% 일치 · 같은 계열 impact·max_strikes 단조 증가 · 예상 밖 파일 0.
  - 신규 19종 텍스처·모델(활 pulling 3)·lang ko/en · 새 PNG 51장 `8-bit RGBA · 크기(무기 64×64 · 방어구 16×16) · rgb<4 0 · 불투명 검정 0`.
- **`KJ_PACK=/workspace/repo/pack/kubejs python3 def_system_qa/run_qa.py`** — **1,850 checks ALL PASS**
  - QuickJS 1,786검사: 방어구 Lv.25/30 수치·감소율·등급·가격·탭 건수(34×4+12=148 · 유니크 136) · 신규 시나리오 `weapons_gear`(무기 24종 공격력·공속·직업·필요 레벨·상점 가격/배지/문구·직업/레벨 제한 lowlevel·wrongjob·공격력·DPS 단조·`weaponRowsOf` 4+2 · 방어구 7줄 · `attackClassOf` · 활 연사 5종 · 단궁/장궁 자세 · 지팡이 원소 5종 `staffOf`/`weaponAtkOf` · `STAFF_IDS` 6 · baseline Lv.25/30).
  - 회귀 4종(ef_weapons_qa · rpgshop_rsa_qa · armor_set24_qa · audit_qa) 모두 ALL PASS.
- **`rpgshop_rsa_qa/qa.py`** — **769 checks ALL PASS** (서버 230 · 클라 296 assert · **8해상도 × 11상태 = 88렌더** 겹침·화면 밖 0)
  - 서버: 카탈로그 136 · 탭 34/34/34/34/12(합 148) · 무기 24 · 방어구 100 · 가격 5표본+13표본 · 줄 9줄(무기 2 + 방어구 7) · `entriesFor` 34.
  - 클라: 헤더·탭 건수 · 서브바 문구 · **페이지 1/2 ↔ 2/2**(`page` 칩·휠 업/다운·페이지 넘김 시 첫 카드 선택) · Lv.25/Lv.30 카드·상세(용기사 갑옷 720,000원 · +24 · 합계 74) · 무기 6종 필터 · 신규 시나리오 `lv30Armor`·`archerWeapon`·`mageWeapon` 렌더.
- **`armor_set24_qa/run_qa.py`** — **2,343 checks ALL PASS** (서버 1,732 · 클라 558 assert · 80렌더)
  - `TIERS` 를 `lv10~lv30` 5티어로 확장 — 20조합 × 2세트/4세트/중첩/2+2(Lv.25+Lv.30 포함)/3+1/타 직업/레벨 미달/생활/해제 복귀 + 4해상도 × 20조합 렌더.
- **`audit_qa/run_all.py`** — **9/9 ALL PASS** (rhino parse 270파일 0오류 · redecl 0 · block-scope 0 · lint fatal 0 · events 0 · ids 0 · channels 0 · load smoke client 149 · server 172).
  - 새 품목 ID 를 `audit_qa/registry.json` 에 반영(kubejs 스크립트·모델에서 추출한 누락분 355개 병합 — 이 중 이번 신규 51종 포함).
- **프리뷰**: `/workspace/downloads/rpg_lv25_30_ef_weapons_preview.png` (1920px 폭 3단 — 전사 탭 무기 6종 + Lv.25 수호성자의 대검 선택 / 방어구 1/2 페이지 Lv.25 수호성자 갑옷 / 방어구 2/2 페이지 Lv.30 용기사 갑옷 · `rgb<4` 0).

## 4. 적용

- `startup_scripts` 다수(`RpgJob_Shared_v1` · `RpgGearStats_Shared_v1` · `RpgShop_Shared_v1` · `RpgCustomWeapons_Shared_v1` · `RpgWeapon_Shared_v1` · `RpgBowSpeed_Shared_v1` · `RpgArcherStyle_Shared_v1` · `RpgMageCast_Shared_v1` · `RpgDetail_Shared_v1`) + `server_scripts`(`RpgJob_Server_v1` · `RpgGearStats_Server_v1`) + `client_scripts`(`RpgShop_Client_v1` · `RpgCustomWeapons_Client_v1`) + 데이터팩 `data/kubejs/capabilities/weapons/*.json` + 에셋(텍스처·모델·lang)이 바뀌었다.
- **서버·클라이언트 모두 게임 재시작** 후 반영(데이터팩은 `/reload` 로도 읽히지만 startup 은 재시작 필수). 새 명령어·새 채널 없음.
