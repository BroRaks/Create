# 🛡️ RRPG 방어구 5단계 — Lv.1 공용 · Lv.5 / 10 / 15 / 20 직업 세트 (2026-12-30 · 2027-01-01 방어 개편 반영)

형락님 지시(원문):
- **`"1렙 5렙 10렙 15렙 20렙 방어구 만들어줘 전직업"`**
- **`"1렙은 공용으로"`**
- **`"방어구이미지는 내가 나중에 이쁜거찾아볼테니 대충만들어"`**

`BroRaks/Create` `origin/main` 반영분. **릴리즈 태그 없음.** 기존 `docs/rpg-lv20-armor.md`(Lv.20 세트) · `docs/rpg-gear-stats.md`를 이어받아
Lv.1 공용 1세트 + Lv.5(기본) · Lv.10 · Lv.15 · Lv.20 직업 세트를 하나의 5단계 체계로 정리했다.

> **2027-01-01 방어력 시스템 개편 (`def / (def + 50)` · `K = 50`)** — 이 문서의 방어력 표·감소율·세트·강화 수치는
> 개편 후 값이다. 요약: 공식 `def/(def+25)` → **`def/(def+50)`**(상한 75% · 최소 피해 0.1 유지) · 방어구 수치 새 표
> (Lv.1 공용 `[1,2,1,1]` 합 5) · 바닐라 철/다이아/네더라이트 RRPG 방어 부위당 `2/4/6`(합 8/16/24 = 13.8/24.2/32.4%) ·
> 수호의 비약 `+4 → +8` · 강화 방어 `+0.5 → +1.0/단계`(공격력 `+0.5 → +0.8/단계`) ·
> 몹·보스는 RRPG 방어력을 `ARMOR_TOUGHNESS` 속성에 저장하고 같은 `def/(def+50)` 곡선으로 경감(바닐라 `ARMOR`는 0으로 차단).
> 상세·밸런스 전후 표는 `docs/rpg-gear-stats.md` · `docs/rpg-balance.md` · `docs/rrpg-boss-void.md`.

## 한눈에

| 구분 | 개수 | 필요 레벨 | 직업 제한 | 방어력 표 (RpgJob_Shared) |
|---|---:|---:|---|---|
| Lv.1 공용 「초보 모험가」 | 4 | Lv.1 | 없음 (전 직업·무직 공용) | `LV1_COMMON.armor` |
| Lv.5 직업 기본 세트 (기존) | 16 | **Lv.5** (2026-12-30 명시) | 해당 직업 전용 | `JOBS[].armor` |
| Lv.10 직업 세트 (신규) | 16 | Lv.10 | 해당 직업 전용 | `JOBS[].armor10` |
| Lv.15 직업 세트 (신규) | 16 | Lv.15 | 해당 직업 전용 | `JOBS[].armor15` |
| Lv.20 직업 세트 (2026-12-25) | 16 | Lv.20 | 해당 직업 전용 | `JOBS[].armor20` |
| **합계** | **68** | | | |

- **이번에 새로 추가한 아이템 36종**: Lv.1 공용 4 + Lv.10 16 + Lv.15 16 (아이콘 16×16 임시 PNG · 모델 JSON · lang ko/en).
- Lv.5 기본 세트 16종은 기존 `kubejs:{job}_{part}` 그대로다. 필요 레벨만 Lv.5 로 명시했다(직업 선택 해금이 Lv.5 라 기존 플레이와 같다).
- 아이콘부터 방어구까지 **부위 순서는 투구 · 갑옷 · 바지 · 신발** (`helmet`·`chestplate`·`leggings`·`boots`).

## 방어력 — 직업 × 레벨 (단조 증가, 역전 0)

부위별 `[투구, 갑옷, 바지, 신발]` → 합계 → 피해 감소(`방어/(방어+50)`, 최대 75% · `docs/rpg-gear-stats.md` 공식 그대로).

| 직업 | Lv.1 공용 | Lv.5 | Lv.10 | Lv.15 | Lv.20 |
|---|---|---|---|---|---|
| 전사 `warrior` | [1,2,1,1] **5** | [3,5,4,2] **14** | [5,8,6,4] **23** | [7,11,9,6] **33** | [10,15,12,8] **45** |
| 도적 `rogue` | [1,2,1,1] **5** | [2,3,3,1] **9** | [3,6,4,3] **16** | [5,8,6,4] **23** | [7,11,8,6] **32** |
| 궁수 `archer` | [1,2,1,1] **5** | [2,4,3,2] **11** | [4,6,5,3] **18** | [6,9,7,5] **27** | [8,12,10,7] **37** |
| 법사 `mage` | [1,2,1,1] **5** | [1,3,2,1] **7** | [3,5,3,2] **13** | [4,7,5,4] **20** | [6,10,7,5] **28** |
| 피해 감소 | 9.1% | 전사 21.9 · 궁수 18.0 · 도적 15.3 · 법사 12.3% | 전사 31.5 · 궁수 26.5 · 도적 24.2 · 법사 20.6% | 전사 39.8 · 궁수 35.1 · 도적 31.5 · 법사 28.6% | 전사 47.4 · 궁수 42.5 · 도적 39.0 · 법사 35.9% |

※ **2027-01-01 개편 — 부위별 겹침 0, 같은 부위는 티어가 오를 때마다 반드시 오른다.** Lv.1 공용은 `[1,2,1,1]` 합 5(9.1%)이고,
Lv.5~20 직업 세트는 직업별 `[투구, 갑옷, 바지, 신발]` 표 그대로다. 가격·등급은 기존(구 방어력 기준) 그대로 유지한다(`ARMOR_LEGACY_DEF`).
- 옛 도사 방어구(법사 전용 통합분)는 예전처럼 필요 레벨·티어 없이 법사 Lv.5 방어력(`armor`)을 쓴다.

## 4부위 풀세트 보너스 (`JOBS[].setBonus`)

RRPG 차원 · 해당 직업 · 그 티어 필요 레벨 충족 · **4부위 모두 같은 티어의 직업 방어구**일 때만 켜진다(섞어 입으면 없음).

2027-01-01 2세트/4세트 분리(`%` 표기 통일 · 2+2 혼용 합산). `2세트 / 4세트` 순.

| 티어 | 전사 | 도적 | 궁수 | 법사 |
|---|---|---|---|---|
| Lv.5 | — | — | — | — |
| Lv.10 | 최대 체력 +3 / 받는 피해 -4% · **방어력 +2** | 치명타 확률 +3% · 이동속도 +4% / 치명타 데미지 +10% | 치명타 확률 +3% · 원거리 피해 +5% / 공격속도 +6% | 마나 회복 +1/초 · 최대 마나 +20 / 스킬 피해 +6% |
| Lv.15 | 최대 체력 +6 / 받는 피해 -7% · 근접 피해 +6% | 치명타 확률 +5% · 이동속도 +6% / 치명타 데미지 +18% · 백어택 피해 +8% | 치명타 확률 +5% · 원거리 피해 +9% / 공격속도 +10% · 치명타 데미지 +12% | 마나 회복 +1.5/초 · 최대 마나 +35 / 스킬 피해 +11% · 스킬 쿨타임 감소 -4% |
| Lv.20 | 최대 체력 +10 / 받는 피해 -10% · 근접 피해 +10% | 최대 체력 +4 · 치명타 확률 +7% · 이동속도 +8% / 치명타 데미지 +25% · 백어택 피해 +12% | 최대 체력 +6 · 치명타 확률 +7% · 원거리 피해 +14% / 공격속도 +14% · 치명타 데미지 +20% | 최대 체력 +4 · 마나 회복 +2/초 · 최대 마나 +50 / 스킬 피해 +16% · 스킬 쿨타임 감소 -8% |

- **최대 체력** — `RpgJob_Server.applyJob` 이 `MAX_HEALTH` 모디파이어(`raks:job_hp`)에 더한다(전사 패시브 +4 · 부적 +2 는 그대로 위에).
- **치명타 확률** — `J.srv.critBaseOf(p)` 가 도적 기본 10% + 부적 3% 위에 세트 치명타를 더하고, 궁수는 세트 치명타만 얹는다.
  `RpgAccessory_Server` 의 치명타 굴림 · `RpgLevel_Server` 의 `rpg:state.critChance` 가 같은 값을 쓴다.
  등 뒤 치명타(+25%p)는 직업을 직접 확인해 **도적만** 적용된다(궁수가 세트 치명타를 받아도 등 뒤 보너스는 안 붙는다).
- **마나 회복** — `RpgJob_Server.onTick` 의 초당 회복(기본 2 · 부적 +50% · 스탯)에 더하고, `RpgLevel_Server` `rpg:state.manaRegen` 표시에도 합산.
- Lv.20 값은 기존 값 그대로이며, 궁수 치명타 · 법사 마나 회복만 얹었다. `LV20_SET_HP` · `LV20_ROGUE_SET_CRIT` 상수는 하위 호환으로 같은 값을 유지한다.

## 필요 레벨 · 직업 제한 검증 (서버 = RRPG 차원)

- 각 티어 방어구는 **그 직업 + 필요 레벨 이상 + RRPG 차원**일 때만 부위 방어력이 적용된다. 아니면 그 부위 0(기본 가죽 방어력까지 상쇄 — 외형만).
- 레벨 미달이면 액션바 안내 1회: `이 방어구는 Lv.N 이상 착용 가능해요 (현재 Lv.X) · RRPG에선 그 부위 방어 효과가 없어요`.
- **Lv.1 공용 세트**는 직업 제한이 없어 `RpgJob.gearOf` 에 잡히지 않고, 바닐라 철·다이아·네더라이트 방어구와 같은 표 경로
  (`RpgGearStats_Shared.commonArmorOf` → `hasRrpgTableArmor` / `rrpgTableArmorDefenseOf` / `rrpgTableArmorReqLevelOf`, `nonJobArmorOf`)를 탄다.
  Lv.1 미만(Lv.0)이면 0 + `이 방어구는 Lv.1 이상 착용 가능해요 (현재 Lv.0)` 안내. 생활 월드에서는 바닐라 가죽 방어구 그대로.
- **강화(Forge) 연동** — 모루 강화의 방어 보너스(`kubejs:forge_armor` ARMOR 모디파이어, **단계당 +1.0** — 2027-01-01 +0.5→+1.0)는 새 티어·공용 세트에도 그대로 더해진다.
  RRPG 방어력 = 부위 목표 방어력 합 + 강화(·물약·스탯) 몫. 예) 전사 Lv.15 풀세트 33 + 강화 +5(4부위 × 5 = +20) = 53 (52.4%).
- 레벨 미달 티어는 `RpgGearStats_Server.checkLevelNotices` 가 그 티어 필요 레벨을 모아 안내한다.

## 아이템 목록 (신규 36종 — 이름 · ID)

ID 규칙: `kubejs:<tier>_<job>_<part>` · 공용 `kubejs:lv1_common_<part>` · 기본 `kubejs:<job>_<part>`.

| 세트 | 직업 | 투구 | 갑옷 | 바지 | 신발 |
|---|---|---|---|---|---|
| Lv.1 공용 「초보 모험가」 | 공용 | 초보 모험가 투구 | 초보 모험가 갑옷 | 초보 모험가 바지 | 초보 모험가 신발 |
| Lv.10 「강철 파수꾼」 | 전사 | 강철 파수꾼 투구 | 강철 파수꾼 갑옷 | 강철 파수꾼 바지 | 강철 파수꾼 신발 |
| Lv.10 「그림자 추적자」 | 도적 | 그림자 추적자 두건 | 그림자 추적자 가죽갑옷 | 그림자 추적자 바지 | 그림자 추적자 신발 |
| Lv.10 「숲의 사냥꾼」 | 궁수 | 숲의 사냥꾼 모자 | 숲의 사냥꾼 코트 | 숲의 사냥꾼 바지 | 숲의 사냥꾼 신발 |
| Lv.10 「별의 학도」 | 법사 | 별의 학도 모자 | 별의 학도 로브 | 별의 학도 바지 | 별의 학도 신발 |
| Lv.15 「철벽 근위」 | 전사 | 철벽 근위 투구 | 철벽 근위 갑옷 | 철벽 근위 바지 | 철벽 근위 신발 |
| Lv.15 「검은달」 | 도적 | 검은달 두건 | 검은달 가죽갑옷 | 검은달 바지 | 검은달 신발 |
| Lv.15 「폭풍 명사수」 | 궁수 | 폭풍 명사수 모자 | 폭풍 명사수 코트 | 폭풍 명사수 바지 | 폭풍 명사수 신발 |
| Lv.15 「신비의 현자」 | 법사 | 신비의 현자 모자 | 신비의 현자 로브 | 신비의 현자 바지 | 신비의 현자 신발 |

- 내구도: Lv.1 200 · Lv.10 420 · Lv.15 520 · Lv.20 600 (기본 Lv.5 300 그대로) · 최대 스택 1 · 가죽 재질 `ArmorItem`(KubeJS `event.create(id, 'helmet'|...)`).
- 등급(바닐라 rarity): Lv.1 common · Lv.5 uncommon(기존) · Lv.10 rare · Lv.15 epic · Lv.20 epic(기존).
- 아이템 툴팁 줄: `RRPG <직업> 전용 · 필요 레벨 Lv.N` / `RRPG 차원에서 <직업>가 입을 때만 방어력이 적용됩니다.` / `4부위 세트 보너스: …`
  (티어 상세 카드의 상단 표 `전용 직업 · 필요 레벨 · 방어력` 은 기존 `Tooltip_Client_v1` · `RpgGearStats_Client_v1` 이 같은 값으로 그린다).

## 임시 아이콘 — 나중에 덮어쓰기만 하면 됨

형락님: `"방어구이미지는 내가 나중에 이쁜거찾아볼테니 대충만들어"` → **부위 실루엣 + 직업 색 + 티어 장식 색**만 다르게 만든 16×16 RGBA 8-bit 플레이스홀더.

- **아이콘(인벤트리·상점) 폴더**: `pack/kubejs/assets/kubejs/textures/item/`
  - `<아이템 ID>.png` — 16×16 RGBA (알파 0/255 · 완전 검정 0픽셀). 예) `lv10_warrior_helmet.png` · `lv15_mage_chestplate.png` · `lv1_common_boots.png`
  - **같은 파일명 그대로 덮어쓰기**만 하면 아이콘이 바뀐다. 모델(`models/item/<ID>.json`)은 `kubejs:item/<ID>` 를 가리키므로 수정 불필요.
- 색 구분: Lv.1 공용 = 린넨 베이지+세이지 그린(직업 문양 없는 기본 실루엣) · Lv.10 = 직업 색+청동 장식 · Lv.15 = 직업 색+로얄 블루 장식 · Lv.20 = 직업 색+금 장식(기존).
  직업 몸 색: 전사 아이보리 · 도적 네이비/슬레이트 · 궁수 흑갈색/크림 · 법사 보라.
- **입은 모습(3D)**: `raks_mobs` `JobArmorGeoRender` 에는 Lv.5 기본 4세트 · Lv.20 4세트만 있다.
  Lv.1·Lv.10·Lv.15 는 3D 모델이 없어 **바닐라 가죽 갑옷 외형**으로 보인다(방어력·세트 보너스는 정상). 나중에 3D 외형을 붙이려면
  `mods-src/raks_mobs` 의 `JobArmorGeoRender`(모델 키 규칙) + `geo/armor/` · `textures/armor/` 에 `lv10_<job>_armor` 같은 키로 추가하면 된다.
- 생성 스크립트(기록용): `armor_sets_lv1_20_work/make_tier_icons.py` (기존 Lv.20 아이콘 템플릿 재사용).

## RRPG 갑옷 상인 상점 (`RpgShop_Shared_v1.js`)

- 갑옷 상인 카탈로그 **32종 → 68종**: Lv.1 공용 4 → Lv.5 16 → Lv.10 16 → Lv.15 16 → Lv.20 16 순.
- 카드 배지 `Lv.1`·`Lv.5`·`Lv.10`·`Lv.15`·`Lv.20` (기본 세트도 부위명 배지 → `Lv.5` 로 통일). 호버 태그: `공용 · 투구 · Lv.1 이상` / `전사 전용 · 갑옷 · Lv.10 이상` 등.
- 공용 세트는 직업 탭(`전사`·`도적`·`궁수`·`법사`)에는 안 나오고 **전체 탭**에만 보인다(`job: 'common'`).
- 가격 (임시 · **2027-01-01 개편 후에도 가격은 기존 그대로** — 구 방어력 `ARMOR_LEGACY_DEF` 기준으로 책정된 표):

| 티어 | 방어력 1 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|---:|
| Lv.1 공용 (`ARMOR_PRICE_LV1_BY_DEF`) | 6,000 | — | — | — | — |
| Lv.5 (`ARMOR_PRICE_BY_DEF`, 기존) | 18,000 | 30,000 | 48,000 | — | — |
| Lv.10 (`ARMOR_PRICE_LV10_BY_DEF`) | 55,000 | 85,000 | 120,000 | 170,000 | — |
| Lv.15 (`ARMOR_PRICE_LV15_BY_DEF`) | 90,000 | 130,000 | 180,000 | 240,000 | — |
| Lv.20 (`ARMOR_PRICE_LV20_BY_DEF`, 기존) | — | 120,000 | 180,000 | 240,000 | 320,000 |

## 바뀐 파일

- `pack/kubejs/startup_scripts/RpgJob_Shared_v1.js` — `TIER_DEFS` · `LV1_COMMON` · `armor10`·`armor15` · `gear10/15`(+Names) · `setBonus` · `setBonusOf`/`setBonusTextOf` · `tierLevelOf`·`isCommonGear`·`armorTierOf` · `gearOf` 티어 반환 · 신규 36종 등록(Lv.10·15·20 공통 루프 + Lv.1 공용). `VERSION 5`.
- `pack/kubejs/startup_scripts/RpgGearStats_Shared_v1.js` — `COMMON_ARMOR_TIER` · `commonArmorOf`·`hasCommonArmor`·`commonArmorReqLevelOf`·`commonArmorDefenseOf` · `hasRrpgTableArmor`·`rrpgTableArmorReqLevelOf`·`rrpgTableArmorDefenseOf` · `vanillaArmorOf` 공용 가죽 대체값 · `pieceDefense` 표 경로. `VERSION 4`.
- `pack/kubejs/startup_scripts/RpgShop_Shared_v1.js` — 갑옷 카탈로그 68종(티어 루프) · 가격표 3개 추가 · `detail` 공용 태그.
- `pack/kubejs/server_scripts/RpgJob_Server_v1.js` — `applyJob` 티어별 방어력·세트 보너스(`setBonusOf(p)`) · `critBaseOf` 궁수 세트 치명타 · `onTick` 법사 마나 회복 · `J.srv.setBonusOf`.
- `pack/kubejs/server_scripts/RpgGearStats_Server_v1.js` — `nonJobArmorOf` · `checkLevelNotices` 를 RRPG 표(공용 포함) 조회로.
- `pack/kubejs/server_scripts/RpgAccessory_Server_v1.js` — 등 뒤 치명타 보너스는 `raks_job === 'rogue'` 일 때만.
- `pack/kubejs/server_scripts/RpgLevel_Server_v1.js` — `rpg:state.manaRegen` 에 세트 마나 회복 합산.
- `pack/kubejs/client_scripts/RpgGearStats_Client_v1.js` — `levelLineFor` · `armorLines` 공용·전 티어 필요 레벨/방어력 줄.
- `pack/kubejs/client_scripts/Tooltip_Client_v1.js` — 필요 레벨 폴백을 RRPG 표 조회로.
- `pack/kubejs/assets/kubejs/textures/item/*.png` 36 · `models/item/*.json` 36 · `lang/ko_kr.json`·`en_us.json` 36줄씩.
- **건드리지 않음**: `PATCH_NOTES.txt` · `Chat_*` · `chat_con/` · `RRPG_*` 지도/섬 · `RpgSkill*` · `SkillTab*` · `pack/mods` · 런처. 새 OP 명령어 없음.

## 검증 (2026-12-30)

- `audit_qa/run_all.py` **9/9 ALL PASS** (rhino parse 254파일 0오류 · redecl 0 · block-scope 0 · lint fatal 0 · events 0 · ids 0 · channels 0 · load smoke client 139 · server 164).
- `armor_sets_lv1_20_work/qa/run_qa.py` **ALL PASS** — 정적 611검사 + QuickJS 2,845검사:
  데이터·등록·단조 증가·중복 ID 0 / 서버 직업×티어 풀세트 방어력·피해 감소·세트 보너스(체력·치명타) / Lv.1 공용(무직 포함·Lv.0 0·안내) /
  레벨 미달·타 직업·혼합 티어·강화(+방어)·생활 월드 / 법사 마나 회복(+1·1.5·2)·`rpg:state` 치명타·마나 회복 / 클라 툴팁 `[필요 레벨]`·`[방어력]` / 상점 68종·가격·필터·상세.
- 임시 PNG 36종 전수: 16×16 · RGBA · 8-bit · 알파 0/255 · 불투명 검정 0픽셀.
- 이전 티어 QA 스냅샷(`lv20armor_qa`·`rpg_gear_stats_qa`·`rpgshop_qa`)은 당시 기대값(기본 세트 tier 없음·법사 Lv.5 4·갑옷 32종)을 담고 있어 이번 변경 뒤에는 그 기대값과 달라진다.
- **적용 조건**: startup(`RpgJob_Shared_v1.js`·`RpgGearStats_Shared_v1.js`·`RpgShop_Shared_v1.js`)이 바뀌었으므로 서버·클라이언트 **게임 재시작** 후 반영(클라도 startup을 받으므로 접속자 재접속 필요).

## 2027-01-01 갱신 — Lv.25 / Lv.30 세트 32종 추가 (7단계 체계)

`1번`(Lv.25/30 직업 방어구·무기 세트) 반영으로 `TIER_DEFS` 에 `lv25` · `lv30` 이 더해져 방어구는 **7단계 100종**이 되었다.
수치·세트 효과·가격표·이름 전체는 **`docs/rpg-lv25-30-gear.md`** 참고.

| 직업 | Lv.25 합계(감소율) | Lv.30 합계(감소율) | 세트 이름 |
|---|---|---|---|
| 전사 | 59 (54.1%) | 74 (59.7%) | 수호성자 / 용기사 |
| 도적 | 42 (45.7%) | 54 (51.9%) | 유령 칼날 / 심연 그림자 |
| 궁수 | 48 (49.0%) | 60 (54.5%) | 천공 명사수 / 성운 사수 |
| 법사 | 38 (43.2%) | 48 (49.0%) | 아크메이지 / 천체 대현자 |

- `RpgJob_Server.setBonusOf` 티어 목록 `['lv10','lv15','lv20','lv25','lv30']` · `RpgDetail.baseline` 30→lv30 · 25→lv25 · `RpgShop_Shared` v3 (가격표 `ARMOR_PRICE_LV25_BY_DEF` · `ARMOR_PRICE_LV30_BY_DEF`, rarity epic).
- 위 본문의 "5단계 68종" 서술은 이 확장으로 "7단계 100종"이 되었다.
