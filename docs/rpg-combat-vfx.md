# 🎬 RRPG 전투 모션·이펙트 25종 차별화 (2026-12-22)

> ⚠️ **2026-12-25 갱신** — 자체 플레이어 전투 모션·평타 참격·검선 트레일(`RpgCombatMotion_Server/Client_v1.js` · `RpgWeaponFx_Server/Client_v1.js` · raks_mobs `CombatRenderHelper`/`CombatMotionClient`/`FirstPersonSwingRenderer`/`WeaponTrail`/`CombatHitstop`/`RaksCombatSfx`)을 **전부 제거**하고 전투 모션·회피·가드는 **Epic Fight 21.18.0** 이 맡는다 — [epic-fight-addon.md](epic-fight-addon.md). 스킬 이펙트(RpgSkillFx · Lv.5 `RaksFx.lv5`)는 유지.

> 사용자 요청: **"이펙트들 하고 때리는 모션좀 다다르게 잘만들어봐"**
> 5직업 무기 평타 모션(`weapon_attributes` 53개 + `RpgWeaponFx_Server_v1.js`)과 액티브 스킬 25종(기본 10 + 상위 15)의 이펙트를 전수 감사해 **겹치는 기하·사운드를 제거하고 스킬마다 고유 시그니처로 재설계**했다. `main` only · 태그/릴리즈 없음 · `PATCH_NOTES.txt`/`AppVersion`/`pack/options.txt` 무변경.

## 파일

| 파일 | 변경 |
|---|---|
| `pack/kubejs/data/kubejs/weapon_attributes/*.json` (49개) | 무기 컨셉별 모션 시퀀스·공격 범위(`range_multiplier` 포함)·휘두름 방향 차별화. 기존 4개(`warrior_sword`·`rogue_dagger`·`mage_staff`·`shaman_talisman`)는 손대지 않음 |
| `server_scripts/RpgWeaponFx_Server_v1.js` | 도적 쌍수(같은 dagger category 두 자루) **4단 콤보** — 오른손 사선 → 왼손 사선 → 찌르기 → X자 교차 피니시. 단일 도적은 기존 3단 유지 |
| `server_scripts/RpgSkillFx_Server_v1.js` | 기본 10종 고유 기하 재설계 + 신규 기하 헬퍼(`shieldWallDust`·`shieldCrestDust`·`crackLineDust`·`domeDust`·`cardDust`·`diamondDust`·`hexDust`) |
| `server_scripts/RpgSkillTierFx_Server_v1.js` | 상위 15종 고유 기하 재설계 + 같은 헬퍼 세트 |
| `downloads/RRPG_전투_모션이펙트_차별화_비교.png` | 5직업 × 5스킬 고유 기하 비교 보드(코드 기반 개념 시각화, 실제 스크린샷 아님) |

## 1) 무기 모션(`weapon_attributes`) 전수 감사

### 중복 제거 전 → 후
- **감사 전**: 근접 41종 중 애니메이션 시퀀스 완전 중복 6쌍 (`abyss_staff`=`kagura_staff`=`yeouiju_staff` 3연·`breeze_dagger`=`thunder_dagger`·`breeze_staff`=`cheongryong_rod`·`ember_staff`=`hwayeom_talisman`·`reed_fan`=`suho_beads`·`banya_beads`=`pungnyeong_fan`), 서로 다른 시퀀스 34종.
- **감사 후**: 근접 41종 **전부 고유 시퀀스(중복 0)** · 사용 Better Combat animation 21종 · category 12종.
- 활 8종은 Better Combat 근접 모션이 없어(`attack_range: 0`, QA가 보장) jar 프리셋 `bow_two_handed_light`(4종)/`bow_two_handed_heavy`(4종)만 상속하고, 차이는 `RpgWeaponFx_Server_v1.js`의 원소별 발사 섬광·화살 궤적으로 낸다.

### 직업·무기 컨셉별 설계
| 직업 | 무기 수 | 모션 컨셉 |
|---|---|---|
| 도적 | 12 (전부 1H `dagger`) | 단일 2~4연타 + 쌍수 8~12타 주기. 무기마다 기본 베기 순서·쌍수 페어·각도·배율·리치가 다름 |
| 법사 | 10 (양손 `staff` 7 · 양손 `battlestaff` 2 · 1H `wand` 1 · 1H `tome` 1) | 지팡이는 수평/수직/회전/강타/찌르기 조합이 각각 다름(`breeze` 3타→`frost` 4타 수직→`tide` 회전→`bloom` slam→`geo` 중량→`abyss` 5타→`kagura` 춤 5타→`thunder` 6타). 완드는 찌르기→즉발 slam→베기, 마도서는 쓸기→올려치기→좌베기 |
| 도사 | 19 (부적검 5 · 부적 3 · 부채 4 · 방울 1 · 염주 2 · 주술봉 3 · 신장대 1) | 부적검=베기·찌르기 조합, 부적=한 손 부적 휘두름, 부채=넓은 쓸기·올려치기, 방울=찌르기, 염주=즉발 타격, 주술봉=양손 회전·slam, 신장대=양손 회전·찌르기 |

### 🗡️ 도적 12종 쌍수(`DUAL_WIELDING_SAME_CATEGORY`) 연속 연타 — Better Combat 2.4.0 jar 검증
Better Combat 2.4.0 `PlayerAttackHelper` 바이트코드 확인 결과:
- 쌍수(양손 모두 `two_handed=false`)이면 타격 번호 `i`는 **짝수=오른손(main, 인덱스 i/2) / 홀수=왼손(off, 인덱스 (i-1)/2)** 로 자동 교대한다.
- `selectAttack` 은 조건(`MAIN_HAND_ONLY`·`OFF_HAND_ONLY`·`DUAL_WIELDING_SAME_CATEGORY` …)을 통과한 공격 배열에서 `idx % len` 으로 고른다.
- 그래서 쌍수 12종 전부를 **`MAIN_HAND_ONLY` ↔ `OFF_HAND_ONLY` 대칭 페어**로 짜서 양손 필터 목록 길이를 같게 맞췄다(주기 어긋남 0). 모든 애니메이션은 jar 실존 23종 안에서만 사용.

주기(오른손 R / 왼손 L 교대 · `stab` = 양손 찌르기 · `cross`/`uncross` = X자 교차):

| 무기 | 쌍수 주기 (R → L → …) | 타수 |
|---|---|---|
| `breeze_dagger` | R우베기 → L우베기 → R좌베기 → L좌베기 → R전환베기 → L전환베기 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `dawn_dagger` | R우베기×2 → R올려×2 → R찌르기 → L좌베기 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `frost_dagger` | R좌베기×2 → R찌르기×2 → R우베기×2 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| **`gale_twin_dagger`** | **R전환베기(우)×2 → R전환베기(좌)×2 → R우베기 → L좌베기 → R찌르기 → L찌르기 → R교차 → L역교차** | **10** |
| `ember_dagger` | R우베기×2 → R좌베기×2 → R올려×2 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `tide_dagger` | R쓸기×2 → R좌베기×2 → R찌르기 → L올려 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `bloom_dagger` | R우베기×2 → R좌베기×2 → R교차 → L역교차 → R찌르기 → L찌르기 | 8 |
| `thunder_dagger` | R우베기×2 → R전환베기×2 → R좌베기×2 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `moonlit_dagger` | R우베기×2 → R찌르기×2 → R좌베기×2 → R올려×2 → R찌르기 → L찌르기 → R교차 → L역교차 | 12 |
| `abyss_dagger` | R좌베기×2 → R우베기×2 → R올려×2 → R찌르기 → L찌르기 → R교차 → L역교차 | 10 |
| `kagura_dagger` | R우베기×2 → R좌베기×2 → R전환베기×2 → **R올려 → L찌르기** → R찌르기 → L찌르기 → R교차 → L역교차 | 12 |
| `celestial_dagger` | R쓸기×2 → R우베기×2 → R좌베기×2 → R교차 → L역교차 → R찌르기 → L찌르기 | 10 |

- 쌍수 조건은 `MAIN_HAND_ONLY`/`OFF_HAND_ONLY` + `DUAL_WIELDING_SAME_CATEGORY` — 양손에 같은 category(`dagger`) 단검을 들었을 때만 쌍수 전용 모션(찌르기·교차)이 나오고, 단일 도적은 자기 무기의 기본 베기 2~4연타만 돈다(기존 12종 전부 유지).
- 원래 있던 `dual_handed_stab` 1개만 MAIN 쪽에 붙어 왼손 주기와 어긋나던 구조를 12종 전부 좌/우 대칭으로 고쳤고, 찌르기·`cross`/`uncross`가 모두 쌍수 주기에 들어가게 했다.

### `RpgWeaponFx_Server_v1.js` — 도적 쌍수 4단 콤보
- **쌍수 감지**: `theme.job==='rogue' && kind==='dagger'` 이고 왼손 아이템도 `dagger` category(커스텀 무기면 `kind:'dagger'`, 아니면 id에 dagger)일 때.
- **1→2→3→4타 흐름**: ① 오른손 사선 참격(오른쪽 치우침·마젠타) → ② 왼손 사선 참격(왼쪽 치우침·보라/진홍의 반대 대각) → ③ 양손 찌르기(직선 돌진 스파크 + 좌우 평행 레일 + 촉끝 마름모 버스트, `ITEM_TRIDENT_RIPTIDE_1` 사운드) → ④ 피니시 X자 교차(더 크고 두꺼운 두 대각 + 백색 코어 + 진홍 보조 대각) 후 1타로 순환.
- 스윙당 파티클 ≤36 유지. 단일 도적(왼손 단검 없음)은 기존 3단(사선→역사선→X자 피니시) 그대로. `lastSwingMeta`에 `dual`·`hand`(`R`/`L`/`stab`/`cross`)·`comboLen`(3 또는 4) 추가.
- 왼손 단검을 해제하면 3단으로 자동 복귀(콤보 리셋).

## 2) 스킬 이펙트 25종 — 고유 기하 + 고유 사운드

### 기본 10종 (`RpgSkillFx_Server_v1.js`)
| 직업 | 스킬 | 고유 기하 | 사운드 시그니처 | 파티클 실측 |
|---|---|---|---|---|
| 전사 | `shield_rush` 방패 돌진 | **수직 방패벽 파동** 3장(높이 2.15~2.55, 세로 틀+가운데 방패 문장) + 좌우 궤도 레일 | SHIELD_BLOCK · RIPTIDE_2 · KNOCKBACK · ANVIL_USE · STRONG | 182 |
| 전사 | `whirl_slash` 회전 베기 | **이중 360° 수평 초승달** (완전 원 2겹 · 위/아래 층) + 불티 링 | SWEEP×2 · STRONG · RIPTIDE_1 · FIREWORK_TW · BLAZE · CRIT | 222 |
| 도적 | `backstab` 뒤치기 | **예리한 X자 참격** + 날끝 에코 + 4방향 바늘 스파이크 (원형 링 제거) | ATTACK_CRIT · SWEEP · RIPTIDE_1 · NOTE · CHIME | 138 |
| 도적 | `shadow_step` 그림자 이동 | **수직 나선 워프 기둥** 출발·도착 2개(나선 2가닥 + 흑연 심) | ENDERMAN_TELEPORT · ENDERPEARL · CHIME | 190 |
| 궁수 | `pierce_shot` 관통 사격 | **직선 고속 바람 빔** — 백색/청록 코어 + 좌우 평행 돌풍 레일 ±0.30 + 나선 리본 + 화살촉 쐐기 | ARROW_SHOOT×2 · TRIDENT_THROW · CHIME · ARROW_HIT | 214 |
| 궁수 | `multi_shot` 다중 사격 | **부채꼴 3갈래 화살** — 갈래마다 화살대+촉 3갈래 쐐기+깃털 | ARROW_SHOOT×3 · FIREWORK_TW · ARROW_HIT | 135 |
| 법사 | `fireball` 화염구 | **3단 동심원 폭발**(백열→화염→잔불) + 방사 불꽃 + 상승 불티 소용돌이 | EXPLODE×2 · BLAZE · EXTINGUISH · FIREWORK_TW · FIRE_CHARGE | 220 |
| 법사 | `lightning` 번개 | **지그재그 단일 낙뢰** 본줄기 + 곁가지 1개 + 지면 전격 별 | THUNDER · IMPACT×2 · CHIME · FIREWORK_TW | 185 |
| 도사 | `heal_field` 회복진 | 회전 이중 마법진 + 6각 별 + 떠오르는 꽃잎 | BREW · CHIME×2 · NOTE · XP | 171 |
| 도사 | `barrier` 결계 | **옥색 육각 실드 구체** — 수평 4링 + 세로 능선 6개 + 공명 파동 링 | BEACON · ENCH · CHIME · RIPTIDE_2 | 190 |

### 상위 15종 (`RpgSkillTierFx_Server_v1.js`)
| 직업 | Lv | 스킬 | 고유 기하 | 사운드 시그니처 | 파티클 실측 |
|---|---|---|---|---|---|
| 전사 | 10 | `earth_shatter` 대지 분쇄 | **방사형 지그재그 균열선 9갈래 + 안쪽 균열 5갈래 + 솟아오르는 흙·금빛 기둥 5개** (3겹 동심원 제거) | STONE_BREAK×2 · ANVIL · EXPLODE · KNOCKBACK | 191 |
| 전사 | 20 | `iron_roar` 철벽 포효 | **부유 방패 문양 + 두 겹 돔 껍질**(경선·위도 고리) | BEACON · SHIELD_BLOCK · ANVIL_USE · ENCH · NOTE · STRONG | 162 |
| 전사 | 30 | `lava_cleave` 용암 일섬 (궁) | **지면을 가르는 두꺼운 직선 화염 검기**(지면 중심 백열+좌우 화염/진홍+불기둥 벽 8곳) + 시전 초승달 | EXPLODE×2 · BLAZE · RIP3 · ANVIL · SWEEP · FIRE_CHARGE | 232 |
| 도적 | 10 | `venom_flurry` 독날 난무 | **3개 각도가 다른 연타 사선** (\, /, —) + 독빛 비산 + 독 연기 | SWEEP×3 · CRIT · BREW | 141 |
| 도적 | 20 | `smoke_veil` 연막 은신 | **낮게 깔리는 구름 팽창 3단**(높이 0.25/0.50/0.75) + 잔상 3개 | MIRROR_MOVE · EXTINGUISH · SWEEP · CHIME · TELEPORT | 157 |
| 도적 | 30 | `abyss_exec` 심연의 처형 (궁) | **거대 X + 역X자 + 바닥 심연 균열 6갈래 + 짧은 암전 비네트**(짙은 자색 alpha 0.16 · 260ms) | STRONG · CRIT · MIRROR_MOVE · ILLUSIONER_CAST · EXPLODE · ANVIL · TELEPORT | 250 |
| 궁수 | 10 | `gale_rain` 질풍 화살비 | **하늘에서 수직으로 쏟아지는 빗줄기 14줄 + 지면 파문 4겹** | ARROW_SHOOT×2 · RIP1 · CHIME · FIREWORK_TW | 187 |
| 궁수 | 20 | `vine_snare` 속박 덩굴 | **바닥에서 위로 감겨 올라오는 에메랄드 덩굴 나선 5줄**(1.35바퀴) + 잎 끝 | GRASS_BREAK×2 · SWEEP · NOTE · XP | 164 |
| 궁수 | 30 | `star_meteor` 성운 유성시 (궁) | **거대 별빛 코어(6각+8각 별) + 궤적 나선 꼬리 + 확산 링 3겹** (직선 빔 제거) | ARROW_SHOOT · RIP3 · EXPLODE · FIREWORK_LB · CHIME · BEACON | 218 |
| 법사 | 10 | `frost_lance` 빙결 창 | **직선 얼음 결정 창 + 마름모 단면 3개 + 쐐기 창끝 + 육각 서리 파편 2개** | GLASS_BREAK · SNOW_BREAK · CHIME · SWEEP · RIP1 | 199 |
| 법사 | 20 | `meteor_fall` 유성 낙하 | **사선으로 떨어지는 화염 메테오 궤적 + 갈라진 크레이터 테두리 3조각 + 분출 스트리크** | EXPLODE×2 · BLAZE · ANVIL · FIREWORK_LB | 217 |
| 법사 | 30 | `thunder_storm` 천벌의 뇌우 (궁) | **5지점 시차 다중 낙뢰 + 지면 전격 육각진**(바깥 고리+육각+내곽 육각+6각 별) | THUNDER · IMPACT×2 · ANVIL · BEACON | 271 |
| 도사 | 10 | `pure_talisman` 정화의 부적 | **부유하며 회전 비행하는 직사각 부적 3장×3장**(8점 외곽+금빛 글리프) + 금빛 정화 파동 | ENCH · NOTE · CHIME · SWEEP | 198 |
| 도사 | 20 | `spirit_totem` 신수 등불 | **중앙에 떠오르는 등불 코어 기둥(y+3.0) + 주기적 확산 파동 링 3겹**(틱마다 2겹 펄스) | BEACON · BREW · FIREWORK_TW · LEVELUP (틱 CHIME) | 187 |
| 도사 | 30 | `immortal_palace` 선인의 천궁 (궁) | **하늘로 열리는 3층 동심 육각 천궁 문양**(위상 0/0.35/0.70) + 중앙·6기둥 상승 빛기둥 + 승천 꽃잎 | BEACON · POWER_SELECT · ENCH · CHIME · NOTE · XP | 244 |

- **사운드 차별화**: 25종 전부 고유 사운드 세트(완전 동일 0쌍, 최대 Jaccard 0.50 — 같은 원소 계열의 핵심음 외 확장음이 겹치지 않음). 사용한 `SoundEvents` 이름은 전부 기존 팩에서 검증된 것만 사용(QA 화이트리스트).
- **같은 원소 계열 분리 예**: `fireball`(3단 동심원 폭발) vs `meteor_fall`(사선 메테오+갈레진 크레이터) · `lightning`(단일 낙뢰) vs `thunder_storm`(5지점+육각진) · `backstab`(작은 예리한 X) vs `abyss_exec`(거대 X+역X+바닥 균열+암전) · `pierce_shot`(직선 빛+평행 레일) vs `star_meteor`(코어+나선 꼬리+확산 링) vs `frost_lance`(결정 창+마름모 단면+육각 파편).

## 3) 성능 · 안전 가드 (기존 유지)
- 파티클 예산: 기본 10종 ≤260 · 상위 일반 ≤260 / 궁극기 ≤320 · 평타 스윙 ≤36 / 적중 24 / 활 발사 28 / 화살 틱 36 유지. 실측 최대 271(천벌의 뇌우 ≤320), 일반 최대 232(용암 일섬 ≤320) / 222(회전 베기 ≤260) — 상한 이내, 레이어 잘림 없음.
- RRPG 차원(`kubejs:rrpg`) 전용 · 파티클은 24블록 안 RRPG 플레이어에게만 · `DustParticleOptions`+`org.joml.Vector3f` 로딩 실패 시 `ParticleSystem` 폴백 · `sinSafe/cosSafe/sqrtSafe` NaN 가드 · 비네트 alpha ≤0.16 · FOV 줌 ≤2.5° · 지형 파괴 토큰 0(폭발 엔티티·블록 변경 없음).
- Rhino 규칙: `var` 만 · 화살표 함수/템플릿 없음 · 블록 스코프 var 누수 0 · `global` 새 키 대입 없음.

## 4) 검증 · 미리보기
- `audit_qa/run_all.py` **9/9 PASS** (Rhino 파스 151파일 0 err · redecl 0 · block-scope 0 · lint fatal 0 · load smoke client/server 0 fail)
- `vfx_qa/run_qa.py` **ALL PASS** (기본 10종 고유 기하 단언 — 수직 방패벽 3장, 360° 4사분면+2층, 뒤치기 4방향 스파이크·원형 링 미반복, 관통 레일/쐐기, 결계 육각 능선 + 사운드 세트 차별화 + 반경 24/폴백)
- `tier_qa/run_qa.py` **ALL PASS** (상위 15종 `fx_signatures` — 균열선/돔 높이/지면 검기/3방향 사선/낮은 연무/심연 균열+암전/수직 빗줄기/상승 나선/별빛 코어+나선 꼬리/결정 창 단면/사선 메테오+크레이터/다중 낙뢰+육각진/부적 카드 3장/등불 기둥/3층 육각 천궁 + 25종 사운드 세트)
- `weapon_fx_qa/run_qa.py` **ALL PASS** (무기 JSON 53개·근접 시퀀스 41종 중복 0·도적 12종 쌍수 주기 시뮬레이션(우/좌 베기·찌르기·cross/uncross 포함, main/off 길이 일치) + 도적 쌍수 4단 FX 12종 전수 + 단일 3단 회귀)
- 미리보기: `downloads/RRPG_전투_모션이펙트_차별화_비교.png` (2400×1600, 5직업×5스킬 다크 보드 · 코드 기반 개념 시각화 명시)

## 5) 2026-12-23 평타 스윙 이펙트 감지 수정 (Better Combat 공격에서 0% 발동 버그)

### 근본 원인
- `RpgWeaponFx_Server_v1.js` 의 스윙(초승달 참격 아크·콤보 1→2→3→4·스윙음)은 서버 틱에서 `ServerPlayer.swinging` / `swingTime` 변화를 보고 발동했다.
- Better Combat 2.4.0 `MinecraftClientInject.pre_doAttack` 은 바닐라 `startAttack` 을 HEAD 에서 취소하고 자체 `startUpswing` 만 호출한다(바이트코드 확인). 이 경로는 바닐라 `player.swing()`(= `ServerboundSwingPacket`)을 **보내지 않고** `bettercombat:attack_animation` 패킷만 보내며, 서버 `ServerNetwork.handleAttackAnimation` 도 `swinging`/`swingTime` 을 세팅하지 않는다.
- → 커스텀 무기 49종(및 기존 4종)의 속성이 Better Combat 에 붙어 있는 정상 상태에서는 **평타 스윙 이펙트가 한 번도 발동하지 않았다**. 적중 링(`AttackEntityEvent`)만 발동. (Better Combat 모션 자체는 정상 작동 — 형락님 인게임 확인.)

### 수정
| 파일 | 내용 |
|---|---|
| `pack/kubejs/client_scripts/RpgWeaponFx_Client_v1.js` (신규) | RRPG 차원에서 클라 틱마다 Better Combat 믹스인 API `MinecraftClient_BetterCombat.getCurrentAttackHand()` 를 읽어 새 공격(왼손 여부·combo current/total·animation 변화 또는 직전 틱 null→활성)을 감지 → `rpg:weapon_fx` `{ act:'swing' }` 전송. 90ms 클라 디바운스, RRPG 차원 한정, BC API 없음/예외 시 조용히 스킵(바닐라 폴백 유지). |
| `pack/kubejs/server_scripts/RpgWeaponFx_Server_v1.js` | 스윙 1회 로직을 `fireSwing(p, st, itemId, now)` 로 분리하고 ① `NetworkEvents.dataReceived('rpg:weapon_fx')` → `onSwingPacket` ② 기존 `tickPlayer` 바닐라 `swinging` 폴백 둘 다 같은 `fireSwing` 을 타게 했다. 두 경로 모두 기존 180ms 쿨타임(SWING_CD_MS)으로 중복 발동을 막는다. `API.CH_PACKET`·`API.swingFromPacket` 추가. |

### 검증
- `weapon_fx_qa/run_qa.py` **ALL PASS** — static + server(fx) 497 + fallback 11 + strict24 10 + **packet 53** (swinging=false 로 패킷만으로 발동·콤보 3단/쌍수 4단·쿨타임·패킷+바닐라 폴백 중복 방지·콤보 리셋·생활 월드/활/빈손/비플레이어 가드·적중 링 연동) + **client 28** (감지·키 변화 재전송·디바운스·차원 이탈/복귀·sendData 예외·BC API 없음·loggedIn 리셋)
- `audit_qa/run_all.py` **9/9 PASS** (Rhino 파스·채널 `rpg:weapon_fx` client→server 일치 0 불일치·로드 스모크)
- 인게임 미검증: 실제 Better Combat `getCurrentAttackHand()` 호출 결과 수신·참격/콤보 육안 확인은 서버·클라 재시작 후 필요. `client_scripts` 신규 파일이라 클라 KubeJS 리로드(재접속 또는 `/reload`)·서버 `server_scripts` 변경은 서버 재시작(또는 `/reload`)으로 적용.

## 6) 2026-12-23 평타 이펙트 남쪽 고정 + 무기별 전투 모션 동일 버그 수정

### ① 평타 이펙트가 항상 남쪽(+Z)으로만 나오던 원인 — KubeJS 2101 의 `getYRot` 이름 재매핑
- `RpgWeaponFx_Server_v1.js` 의 `hLook(e)` 는 `typeof e.getYRot === 'function'` 일 때만 `e.getYRot()` 를 읽고 아니면 `yaw = 0` 으로 두었다. `yaw=0` 의 전방 벡터는 `(0, +1)` = **남쪽**이다.
- KubeJS 2101.7.2 의 Rhino 포크는 `Entity.getYRot()` / `getXRot()` 에 `@RemapForJS("getYaw")` / `@RemapForJS("getPitch")` 를 붙여 노출한다(`kubejs-neoforge-2101.7.2-build.381.jar` → `dev.latvian.mods.kubejs.core.mixin.EntityMixin`, `CachedMemberInfo.getName()` 이 rename 을 원래 이름 대신 등록). 그래서 스크립트에서는 `getYaw()`(프로퍼티 `yaw`) / `getPitch()`(프로퍼티 `pitch`) 만 존재하고 `e.getYRot` 은 `undefined` 였다.
- 결과: 실제 시선과 무관하게 `yaw = 0` → 모든 참격 아크·쌍수 찌르기·활 발사 섬광·마법 구체·꽃잎 잔상이 **남쪽 고정**으로 퍼졌다(수평 전용이던 `hLook` 은 pitch 도 쓰지 않아 위·아래 조준도 반영되지 않았다).
- **수정**: `angleOf()` 로 KubeJS 이름(`getYaw`/`getYaw` 프로퍼티 `yaw`, `getPitch`/`pitch`)을 먼저, Mojang/예전 이름(`getYRot`/`yRot`, `getXRot`/`xRot`)은 폴백으로 읽는다. `hLook` 이 3D 시선 `(vx, vy, vz)` 를 돌려주고, `PITCH_TILT(0.85)` 로 전방 거리에 비례해 아크(`arcPoints`)·회전(`spinPoints`)·찌르기·원소 구체·꽃잎·활 발사구의 높이를 위·아래 시선에 맞춰 기울이며 바닥(`pos.y + 0.06`) 아래로는 내리지 않는다. `pitch 0` 에서는 기존 기하와 동일하다.
- 같은 `getYRot`/`getXRot` 전용 읽기를 쓰던 스킬 이펙트 방향 보조 함수도 함께 고쳤다: `RpgSkillFx_Server_v1.js`(`lookVec`/`hLook`, `multi_shot`), `RpgSkillTierFx_Server_v1.js`(`hLook`), `RpgSkill_Server_v1.js`(`yawOf`/`pitchOf`), `RpgMageCast_Server_v1.js`(`yawOf`/`pitchOf`), `RpgFastBow_Server_v1.js`(화살 발사 각도), `RpgBossSpore_Server_v1.js`(전방 부채꼴 휩쓸기 방향).

### ② 무기들 때리는 모션이 모두 Better Combat 기본 모션처럼 보이던 원인
- Better Combat 2.4.0 `WeaponRegistry.loadAttributes(ResourceManager)` 는 `listResources("weapon_attributes", .json)` 로 `data/<ns>/weapon_attributes/<item>.json` 을 읽어 아이템 ID(`kubejs:<base>`)로 등록하고, 등록이 없을 때만 `WeaponAttributesFallback` 이 아이템 ID 정규식으로 jar 프리셋을 붙인다(바이트코드 확인).
- `kubejs/data` 팩 로드·경로·ID·스키마는 정상이다(`KubeFileResourcePack.listResources` → `kubejs:weapon_attributes/<base>.json`, RRPG 차원이 같은 팩에서 도는 것으로 확인). 49종 커스텀 무기는 이미 무기별 고유 시퀀스를 가지고 있었다.
- **그러나 플레이어가 실제로 드는 무기 쪽이 기본 모션이었다.**
  - 직업 선택 때 지급되는 **직업 기본 무기 4종**(`warrior_sword`·`rogue_dagger`·`mage_staff`·`shaman_talisman`)의 `weapon_attributes` 가 `{"parent": "bettercombat:sword" / "dagger" / "staff" / "wand"}` 뿐 — jar 프리셋 그대로라 Better Combat 기본 모션.
  - 1.5.36 보스 보상 **균사왕의 도끼창**(`kubejs:mycelia_halberd`)은 `weapon_attributes` 파일 자체가 없어 BC 폴백(`halberd` 정규식) → 기본 도끼창 프리셋.
- **수정**: 4종에 무기별 고유 시퀀스를 부여(전사 검 4연타 올려베기→우베기→내려찍기→찌르기 · 도적 단검 4연타 찌르기→우베기→찌르기→좌베기 · 법사 지팡이 4연타 찌르기→좌사선→회전→강타 · 도사 부적검 4연타 긋기→베기→즉발타격→찌르기), `mycelia_halberd.json` 신규(양손 `halberd` · `pose_two_handed_polearm` 5연타: 찌르기→쓸기→내려베기→회전→강타). 근접 46종(커스텀 41 + 기본 4 + 도끼창 1) 시퀀스 중복 0. 생성기는 `weapon_fx_qa/gen_weapon_attributes.py`.

### 검증
- `weapon_fx_qa/run_qa.py` **ALL PASS** — static/json PASS(JSON 54개 · 근접 46종 중복 0 · animation 21종 · category 14종 · BC 로더 ID 매칭 · RpgWeapon_Shared kubejs 무기 누락 0) / server(fx) 497 / fallback 11 / strict24 10 / packet 53 / **direction 60**(8방향 + 16방향×4무기 = 64 · 활 5방향 · pitch −75~+75 상하 기울기·바닥 하한 · Mojang 이름/프로퍼티 폴백) / client 28 → 실패 0. 목 `MockPlayer` 는 실게임처럼 `getYaw()/getPitch()` 만 제공(`getYRot` 없음)하며, 수정 전 코드로 돌리면 yaw 90(서쪽) 에서도 아크가 `(0, +1.70)` 남쪽에 찍혀 실패를 재현했다.
- `audit_qa/run_all.py` **9/9 PASS** · `vfx_qa/run_qa.py` ALL PASS(회귀).
- 적용: `server_scripts` 7개 파일 + `data/kubejs/weapon_attributes` 5개 파일 변경 → 서버 재시작(또는 `/reload`) + 클라 모드팩 재동기화(접속 시 WeaponRegistry 재전송).

## 7) 2026-12-24 combat 모드 3종 제거 → 독자 전투모션 · 납도 · 3D 참격 · 저스트 패링 전환

형락님 확정: `"combat 관련 모드 다빼고"` · `"우리가 독자적인 모션으로 하자"` · `"대검이면 진짜 대검느낌해서 누가 옆에서 보면 양손으로 큰 대검 들고있게하던가"` · `"비전투 시간이길어지면 등에 매고있는 그런거도해주고"` · `"때릴때 다충 파티클나오게하지말고 고퀄이미지로 타격감있게하고"` · `"방패나 대검이나 우클릭으로 공격막는게 가능한 장비들 정확한 타이밍에 막으면 패링 사운드나면서 막고"` · `"쌍도같은거도 우클가드있고한거지"` · `"전투모션하고는 생활월드에서는 기본마크로 나오는거지?"`

### ① 제거
- `pack/mods/` 에서 정확히 3개 jar: `bettercombat-neoforge-2.4.0+1.21.1.jar`(1.0 MB) · `combat_roll-neoforge-2.0.6+1.21.1.jar`(192 KB) · `player-animation-lib-forge-2.0.4+1.21.1.jar`(200 KB) → **1.38 MB 절감**.
- Better Combat 전용 데이터 `pack/kubejs/data/kubejs/weapon_attributes/` 54개 JSON 삭제.
- `RpgSkill_Server_v1.js`(`net.combat_roll...` null-guard) · `RpgJob_Server_v1.js`(`combat_roll:recharge` null-guard) 는 클래스 없으면 조용히 스킵하도록 이미 방어돼 있어 수정 불필요 — 이후 §8⑥ 에서 `combat_roll:recharge` 모디파이어는 제거하고 `J.srv.dodgeRechargeBonus` 로 전환했다.
- `combat_motion_qa/audit_deps.py`: `pack/mods` 128 jar + `pack-builder/split-mods`(Cataclysm 분할 part) + JarJar 내장 jar 까지 modId/의존성 검사 → **신규 필수 누락 0건 · 제거 3종 의존 0건**(제거 전 main 에서는 bettercombat·combat_roll 이 playeranimator 를 요구하던 것이 제거 후 사라짐; `EasyShulkerBoxes → iteminteractions` 1건은 제거 전 main 에서도 동일한 기존 누락).

### ② raks_mobs 모드 확장 (Java · `mods-src/raks_mobs/`)
| 파일 | 내용 |
|---|---|
| `combat/CombatStyle.java` | 스타일 14종 ID(0 NONE · 1 GREATSWORD · 2 DUAL · 3 DAGGER · 4 SHIELD · 5 STAFF · 6 TOME · 7 TALISMAN · 8 CHARM · 9 FAN · 10 BEADS · 11 BELL · 12 BOW · 13 HALBERD), 커스텀 49 + 직업기본 5 + 바닐라 표, `styleOf(main,off)`(쌍수 단검=DUAL, 보조 방패=SHIELD), `isGuardCapable`=SHIELD·GREATSWORD·HALBERD·DUAL. 상수 PARRY_WINDOW_MS 220 · SHEATHE_DELAY_MS 6500 · GUARD_REDUCE 0.65 · PARRY_COOLDOWN_MS 900 · GUARD_REPRESS_MS 350 · PARRY_HITSTOP_MS 80. |
| `combat/RaksCombatSfx.java` | `parry/guardBlock/unsheathe(level,x,y,z)` → 자체 합성 사운드 `raks_mobs:combat.parry/guard/unsheathe`, `stagger(attacker, awayX, awayZ, 0.9, 20틱)` → 넉백 + 둔화. |
| `client/combat/CombatMotionClient.java` | 엔티티별 애니메이션 상태(스윙·가드·패링·가드히트·마지막 전투 시각), `onSwing/onGuard/onParry/onGuardHit/clear/snapshot/isSheathed`. 로컬 플레이어 패링 시 `CombatHitstop.trigger(80)`. |
| `client/combat/CombatHitstop.java` | 로컬 틱 히트스톱(최대 150ms). |
| `client/combat/CombatRenderHelper.java` | `applyPose(PlayerModel, LivingEntity)` — idle/guard/parry/attack(스타일·콤보단계별) 키프레임, 좌우 팔·`body.xRot/yRot`·`head` 보정, 활 당김 중 스킵. `overrideHeldItem(...)` — 손에 든 무기를 스타일별 크기(GREATSWORD 1.50× · HALBERD 1.68× · DUAL 1.08× · STAFF 1.22×)와 각도로 다시 렌더(양손 대검은 옆에서 봐도 큰 대검). `renderSheathed(RenderLivingEvent.Post)` — 비전투 6.5초 뒤 등에 비스듬히 매기(GREATSWORD -38° · STAFF +34° · DUAL X 교차 · BOW 등), 발도 순간 즉시 사라짐. 1인칭·생활 월드·활 당김은 스킵. |
| `client/combat/CombatRenderEvents.java` | `RenderLivingEvent.Post` 구독. |
| `mixin/PlayerModelMixin` · `ItemInHandLayerMixin` · `MinecraftMixin` + `raks_mobs.mixins.json` | `setupAnim(LivingEntity;FFFFF)V` TAIL 자세 덮어쓰기 · `renderArmWithItem(LivingEntity;ItemStack;ItemDisplayContext;HumanoidArm;PoseStack;MultiBufferSource;I)V` HEAD 취소(커스텀 무기 렌더) · `tick()V` HEAD 히트스톱 시 틱 정지. `neoforge.mods.toml` 에 `[[mixins]] config = "raks_mobs.mixins.json"`. |
| `client/fx/RaksFx.java` · `RaksFxRenderer.java` | FX 5종 추가: `slashArc`(휘어지는 참격 아크 리본 · tilt/sweep/dir) · `hitFlash`(적중 스타 플래시) · `shockRing`(충격파 링) · `critSpark`(크리티컬 스파크) · `parryFlash`(금빛 패링 링). `event.getCamera().rotation()` 기준 카메라 빌보드. |
| 텍스처 5종 `assets/raks_mobs/textures/fx/` | `slash_arc.png` 1024×256 · `hit_flash.png` 512² · `shock_ring.png` 512² · `crit_spark.png` 256² · `parry_ring.png` 512² — 흰색+알파, 버텍스 틴트. 생성기 `tools/generate_combat_fx.py`. |
| 사운드 3종 `assets/raks_mobs/sounds/` + `sounds.json` + `ModSounds` | `combat_parry.ogg` 0.58s(비화성 금속 클랭) · `combat_guard.ogg` 0.24s(둔탁) · `combat_unsheathe.ogg` 0.30s(발도 스크레이프). 생성기 `tools/generate_combat_sounds.py`(기존 25종·`sounds.json` 유지). |

### ③ KubeJS (`pack/kubejs/`)
- `client_scripts/RpgWeaponFx_Client_v1.js` (v2): Better Combat `getCurrentAttackHand()` 제거 → **바닐라 `swinging`/`swingTime` 리셋 감지**로 `rpg:weapon_fx {act:'swing'}` 전송(90ms 디바운스 · rrpg/rrpg_boss 전용).
- `server_scripts/RpgWeaponFx_Server_v1.js`: `emitSwing`/`emitHitRing` 에서 Dust 파티클 아크·링 완전 제거 → `rpg:combat_motion {act:'swing' | 'hit'}` 을 주변 48블록(+자신) 브로드캐스트. 스타일·콤보단계별 참격 파라미터(대검 3타 가로→내려→올려, 쌍수 4단 오른손→왼손→양손 찌르기→X자) · `LAST_SWING_META.style` 추가. 활 발사·화살 궤적은 기존 유지.
- `server_scripts/RpgCombatMotion_Server_v1.js` (신규): `rpg:combat_input {act:'guard', on, style}` 수신 → RRPG 차원·가드 가능 장비(방패·대검·도끼창·쌍도)·재입력 350ms 검증 → `rpg:combat_motion {act:'guard'}` 브로드캐스트(최초 발도 시 `unsheathe`). `LivingIncomingDamageEvent`(NativeEvents)에서 **저스트 패링**: 가드 시작 220ms 이내 & 쿨타임(900ms) 경과 → `setCanceled(true)` 피해 0 · `act:'parry'` 섬광 · 패링음 · 공격자 `stagger` · 액션바 `✦ 저스트 패링!`. 그 외엔 **일반 가드**: `setAmount(원래×0.35)`(65% 경감 · 방패는 이어지는 바닐라 막기로 0) · 180ms 간격 `act:'guard_hit'` · 액션바 `가드 — 피해 65% 경감`. 공격자 엔티티 없는 피해(낙하·화염)·자기 피해는 무시. 서버 틱: 하트비트 1.2s 타임아웃 · 장비/차원 변경 시 가드 해제 · 상태 정리. 생활 월드 100% OFF.
- `client_scripts/RpgCombatMotion_Client_v1.js` (신규): 매 틱 `RaksFx.setDim` · 우클릭(`keyUse.isDown`) 홀드 → `rpg:combat_input`(on/off, 500ms 하트비트, 로컬 예측 `CombatMotionClient.onGuard`) · GUI/사망/차원 이탈 시 해제 · `rpg:combat_motion` 수신 → `CombatMotionClient.onSwing/onGuard/onParry/onGuardHit` + `RaksFx.slashArc/hitFlash/shockRing/critSpark/parryFlash`(쌍수 3타 전방 히트 플래시, 4타 반대 대각 두 번째 아크). 생활 월드 OFF.

### ④ 검증
- `mods-src/raks_mobs/build.py` 실제 컴파일 성공(javac 21 · NeoForge 21.1.268) → `pack/mods/raks_mobs-1.0.0.jar` 교체(1.95 MB · class 27 · resource 65).
- `combat_motion_qa/run_qa.py` **11/11 ALL PASS** — static 6(제거·스타일 4곳 일치·상수 Java↔JS·jar·믹스인·스크립트) + server 165/163 + client 103 + deps + preview.
- `audit_qa/run_all.py` **9/9 ALL PASS**.
- 미리보기: `/workspace/downloads/RRPG_독자전투모션_납도_패링_미리보기.png` (2400×1600 · 4컷: 양손 대검 · 비전투 등 납도 · 쌍도 X자 · 저스트 패링).
- 적용: 서버 재시작(서버 스크립트·모드) + 클라 `raks_mobs-1.0.0.jar` 재동기화 + 모드팩에서 제거된 3개 jar 삭제. 인게임 육안 확인은 다음 접속 때 필요(코드·QA 기준).

## 8) 2026-12-24 회피기 — 왼쪽 Alt · 4방향 스텝/구르기 · 무적 프레임

형락님 확정: `"왼쪽alt에 똑같이 추가해줘 모션도 자연스럽게"` · `"스탭도 만들고"`

### ① 키 입력 — 왼쪽 Alt 하나로 스텝 · 구르기 (`client_scripts/RpgCombatMotion_Client_v1.js`)
- **왼쪽 Alt** = `GLFW 342`. `InputConstants.isKeyDown(mc.getWindow().getWindow(), 342)` 매 틱 폴링 (버프·키매핑 충돌 0).
- **톡 짧게 누름 (<180ms)** → 누른 **즉시** `{ act:'dodge', kind:'step', dir, dx, dz, dur:260 }` 전송.
- **길게 누름 (≥180ms)** 또는 **300ms 안 더블탭** → 같은 누름을 `kind:'roll'` 로 **승격**(`dur:420`). 서버가 320ms 창 안의 스텝→구르기를 쿨타임 예외로 승격 처리.
- **4방향 판정**: W/A/S/D 입력을 바라보는 yaw 기준으로 `dir` 0 앞 · 1 뒤 · 2 좌 · 3 우 로 결정 (무입력 = 앞, 대각선은 앞뒤 축 우선). `dx/dz` 는 방향 단위벡터.
- **차원 게이트**: `kubejs:rrpg` · `kubejs:rrpg_boss` 전용. GUI 열림 · 사망 · 관전 · 탑승 · 생활 월드 = 100% OFF.
- 로컬 예측: 전송 성공 시 `CombatMotionClient.onDodge(selfId, kind, dir, dur)` 를 즉시 호출, 클라 자체 쿨타임 미러(스텝 1,000ms · 구르기 1,400ms · 승격 320ms)로 중복 전송을 막는다.
- **클라이언트 직접 추진 (2026-12-24 실기 수정)**: 실기에서 모션·사운드·먼지 FX는 나왔지만 **실제 이동이 0블록**이었다. 1.21.1은 플레이어 이동이 클라이언트 권위라 서버 `setDeltaMovement`+`hurtMarked` 만으로는 `LocalPlayer` 가 움직이지 않는다. → 전송 성공 즉시 클라가 스텝 260ms·구르기 420ms 동안 매 클라 틱 `mc.player.setDeltaMovement(dx × speed × 1.15 × (1−진행도)², 기존 y, dz × speed × 1.15 × (1−진행도)²)` 로 직접 민다(`LOCAL_MOVE_SCALE=1.15`, 지상 마찰 0.546 보정 · 체감 거리 스텝 ~2.25블록 · 구르기 ~3.9블록). `y` 속도는 보존하고 GUI·사망·관전·차원 이탈 시 즉시 취소. 로컬 예측 뒤 늦게 도착한 서버 `dodge` 에코는 500ms 안 같은 kind·dir 이면 Java 모션을 다시 시작하지 않는다.

### ② 밸런스 수치 (Java `CombatStyle.java` ↔ 서버 ↔ 클라 동일 값)
| 구분 | 스텝 `kind:'step'` | 구르기 `kind:'roll'` |
|---|---|---|
| 발동 | 왼쪽 Alt 톡 (<180ms) | 길게 누름 (≥180ms) · 300ms 내 더블탭 |
| 지속 | 260ms | 420ms |
| 수평 추진 속도 | 0.82 블록/틱 | 1.03 블록/틱 |
| 무적 프레임 | 260ms | 350ms |
| 쿨타임 (공유) | 1,000ms | 1,400ms |
| 사운드 | `raks_mobs:combat.step` (가벼운 바람) | `raks_mobs:combat.dodge` (천 스침+바람+착지) |
| FX | 발밑 먼지 링 2겹(잔상, 0.45 / 0.78 반경) | 출발 먼지 링(0.60) + 종료 틱 착지 shockRing(1.25) |
| 액션바 | 없음 (2026-12-24 형락님 요청으로 제거) | 없음 |

### ③ 서버 판정 (`server_scripts/RpgCombatMotion_Server_v1.js`)
- `rpg:combat_input { act:'dodge', kind, dir, dx, dz, dur }` 수신 → RRPG 차원 · 생존 · 비탑승 검증. **방향은 클라 dx/dz 를 무시하고 서버가 `dir` + yaw 로 재계산**.
- **임펄스**: `p.setDeltaMovement(dir.x × speed, 기존 y, dir.z × speed)` + `hasImpulse` + `hurtMarked`(모션 패킷 동기화) · `fallDistance = 0` — y 는 띄우지 않고 바닥에 붙여 민다.
- **이동 곡선**: 지속 시간 동안 서버 틱마다 `속도 = speed × (1 − 진행도)²` 로 다시 잡아 부드럽게 감속(공중·얼음에서도 일정한 거리).
- **무적 프레임**: `LivingIncomingDamageEvent` 에서 회피 시작 후 260ms(스텝) / 350ms(구르기) 이내 피해를 `setCanceled(true)` — 보스 패턴·몬스터 공격 모두 회피. **낙하(fall) · 세계 밖(out_of_world) · kill(generic_kill/BYPASSES_INVULNERABILITY) 제외**.
- **공유 쿨타임**: 직전 회피 종류에 따라 스텝 1,000ms · 구르기 1,400ms. 단 스텝 발동 후 320ms 안의 구르기 요청은 승격으로 허용(쿨타임은 구르기 1,400ms 로 새로 시작).
- **도적 패시브 '스텝/구르기 재충전 +20%'**: `global.RpgJob.srv.dodgeRechargeBonus(p)` (RRPG 차원의 `rogue` 만 0.20) → 공유 쿨타임 `Math.round(기본 ÷ 1.2)` = **스텝 833ms · 구르기 1167ms**. 회피 시점의 쿨타임을 `st.dodgeCooldownMs` 에 저장해 다음 회피 판정에 쓴다(승격 뒤에는 구르기 1167ms 로 새로 시작). 클라 쿨타임 미러(`canSendDodge`)도 `RpgLevel.cli.state().job === 'rogue'` 면 같은 833/1167ms 를 쓴다.
- **액션바 문구 없음**: 2026-12-24 형락님 `"스텝! 이런 문구 뜨는거도 지워줘"` → `onDodge` 의 `스텝!`/`회피!` `displayClientMessage` 를 제거(모션·사운드·먼지 링 FX만). 가드·패링 액션바는 그대로.
- 브로드캐스트: 시작 `rpg:combat_motion { act:'dodge', eid, kind, dir, dx, dz, dur, iframe, x, y, z, yaw }` · 종료 틱 `{ act:'dodge_end', eid, kind, dir, x, y, z }` → 주변 48블록(제3자에게도 동일 모션·FX).

### ④ 모션 · 사운드 (Java `mods-src/raks_mobs/`)
- `CombatMotionClient.onDodge(eid, kind, dir, dur)` — 엔티티별 `dodgeStartNs/dodgeDurNs/dodgeKind/dodgeDir`. 같은 종류 90ms 내 중복(로컬 예측+브로드캐스트)은 무시.
- `CombatRenderEvents` — `RenderLivingEvent.Pre` 에서 `applyDodgeTransform`(pushPose + 변환), `Post` 에서 `finishDodgeTransform`(popPose) 뒤 `renderSheathed`.
  - **구르기**: 전신을 몸통 중심(y 0.85)에서 진행 방향으로 **360° ease-in-out(cubic)** 회전. 앞 = 오른쪽 축 −360° · 뒤 = +360° · 우 = 앞 축 +360° · 좌 = −360° + 웅크림 높이 −0.10.
  - **스텝**: 굴리지 않고 진행 방향으로 sin 곡선 기울임(앞 −0.30rad · 뒤 +0.16 · 좌 −0.26 · 우 +0.26) + 상체 숙임(−0.12).
- `CombatRenderHelper.applyDodgeLimbPose` — 바닐라 자세에서 블렌딩: 구르기는 팔·다리를 접은 공 모양 웅크림(진입/복귀 16% 램프), 스텝은 방향별 대시 자세(앞: 앞다리 굽힘·뒷다리 뻗음·팔 뒤로, 좌우: 옆다리 벌림·균형 팔).
- 사운드 2종 추가(총 30종): `combat_step.ogg` 0.24s(대역 노이즈 900→3200Hz 바람 + 짧은 발 박차기) · `combat_dodge.ogg` 0.48s(700Hz 천 스침 + 500→2500→900Hz 바람 + 0.36s 착지 쿵). `tools/generate_combat_sounds.py` · `sounds.json` · `ModSounds.COMBAT_STEP/COMBAT_DODGE` · `RaksCombatSfx.dodgeStep/dodge`.

### ⑤ 검증
- 2026-12-24 이동 0블록 수정 후 `combat_motion_qa/run_qa.py` **11/11 ALL PASS** — server 328/326 checks · client **206 checks**(클라 로컬 추진 첫 틱·y 보존·스텝 2.25블록·구르기 3.9블록·방향·GUI 즉시 취소·서버 에코 재시작 방지 포함) · `audit_qa/run_all.py` **9/9 ALL PASS**.
- `mods-src/raks_mobs/build.py` 재빌드 성공 (class 27→28 = `CombatRenderHelper$DodgeView` 내부 클래스 1개 추가 · 사운드 3→5 · 기존 27클래스·믹스인 3종·몹 에셋·전투 FX 5종 보존).
- `combat_motion_qa/run_qa.py` **11/11 ALL PASS** — server 288/286 checks · client 174 checks (스텝/구르기 4방향 · 홀드/더블탭 승격 · 공유 쿨타임 · 무적 0/200/260·350 경계 · 261/351 피격 · fall/out_of_world/kill 제외 · 생활 월드 OFF · 탑승/관전/사망 차단 · dodge_end 착지 FX · 사운드 5종).
- `boss_spore_qa/run_qa.py` · `rrpg_bearboar_qa/run_qa.py` · `audit_qa/run_all.py` **9/9 ALL PASS**.
- 적용: 서버 스크립트 재시작 + 클라 `raks_mobs-1.0.0.jar`·`RpgCombatMotion_Client_v1.js` 재동기화. 인게임 손맛(모션 각도·거리감)은 접속 확인 후 미세 조정 대상.

### ⑥ 2026-12-24 후속 — 도적 구르기 패시브 연동 + 액션바 문구 제거
- 형락님: `"도적 구르기 패시브도 고치고"` · `"스텝! 이런 문구 뜨는거도 지워줘"`
- **연동**: `RpgJob_Server_v1.js` 의 옛 `combat_roll:recharge` 모디파이어(`rollBonus`·`raks:job_roll`, BuiltInRegistries 속성 조회)를 제거하고 `J.srv.dodgeRechargeBonus(p)` + `J.srv.jobIdOf(p)` 브리지를 추가. `RpgCombatMotion_Server_v1.js` 가 회피 시 이 값을 읽어 공유 쿨타임 ÷1.2 (도적 스텝 833ms · 구르기 1167ms, 그 외 직업 1000/1400 그대로). `RpgCombatMotion_Client_v1.js` 클라 쿨타임 미러도 `RpgLevel.cli.state().job` 이 `rogue` 면 833/1167ms.
- **문구**: `RpgCombatMotion_Server_v1.js` `onDodge` 의 `§b스텝!` / `§e회피!` 액션바 제거(모션·사운드·먼지 링 FX만). 가드·패링 액션바는 유지.
- **설명**: `RpgJob_Shared_v1.js` 도적 패시브 문구 → `치명타 10% (피해 +50%) · 스텝/구르기 재충전 +20% (왼쪽 Alt)` · 헤더의 Combat Roll 언급 정리.
- **검증**: `combat_motion_qa/run_qa.py` **11/11 ALL PASS** — server 328/326 checks · client 188 checks (도적 스텝 832/833ms · 구르기 1166/1167ms 경계 · 승격 뒤 1167ms · 전사 그대로 1000/1400 · 생활 월드 보너스 0 · 액션바 문구 0) · `rpgskill_qa` · `skill_all50_qa` 315/315 · `audit_qa` **9/9 ALL PASS**.

### ⑦ 2026-12-24 실기 콘솔 버그 수정 + 회피 조작감 개편 (WASD 더블탭 스텝 · 왼쪽 Alt 즉발 구르기)
- 형락님 실기 콘솔: `RpgCombatMotion_Server_v1.js#530/#741: dodgeMove/dodgeTick 오류: InternalError: Can't find method net.minecraft.world.entity.Entity.setDeltaMovement(number,number,number).`
  - 원인: KubeJS 2101 `EntityMixin` 이 3-double 오버로드에 `@RemapForJS("setMotion")` 을 붙여 JS 에서는 `p.setDeltaMovement(x,y,z)` 가 보이지 않는다(남는 건 `setDeltaMovement(Vec3)` 뿐). 실제 Rhino 2101.2.7 + `RemapForJS` 스텁으로 동일 오류 재현 확인.
  - 수정: 서버 `applyImpulse(p, vx, vy, vz)` → `p.setDeltaMovement(new Vec3Cls(vx, vy, vz))` + `hasImpulse` · `hurtMarked`(폴백 `p.setMotion`). 클라 로컬 추진도 `pl.setDeltaMovement(new Vec3Cls(...))`.
- 형락님 지시: `"스텝은 aa dd 이런씩으로 방향키 연타하면 발동으로해주고 구르기를 왼쪽 alt"`
  - **스텝(`kind:'step'`)**: 같은 방향키(0 W 앞 · 1 S 뒤 · 2 A 좌 · 3 D 우)를 `STEP_DOUBLE_TAP_MS=270ms` 안에 두 번 톡 → 그 방향 스텝. GUI(채팅·인벤 등)·사망·관전·탑승·생활 월드에서는 탭 상태를 삼켜 발동 0.
  - **구르기(`kind:'roll'`)**: 왼쪽 Alt 한 번 누르면 **딜레이 없이 즉시(0ms)** 구르기. 방향은 그 순간 누른 방향키 쪽, 무입력이면 앞. 구 `DODGE_HOLD_MS`(180ms 홀드 승격)·Alt 더블탭 분기 제거(서버의 `DODGE_HOLD_MS`/`DODGE_DOUBLE_TAP_MS` 상수는 Java `CombatStyle` 대조용으로 유지, 스텝 직후 320ms 구르기 승격 규칙도 유지).
- 검증: `combat_motion_qa/run_qa.py` **13/13 ALL PASS** — server 398/396 · client 333 checks(더블탭 270ms 경계 · 단타/느린 탭 무발동 · Alt 즉발 구르기·방향 · 공유 쿨 1000/1400 · 도적 833/1167 · GUI/생활 OFF) · real Rhino Vec3/remap 재현→수정 5 checks · `audit_qa` **9/9 ALL PASS**.

## 9) 2026-12-24 2차 — 1인칭 평타·눈높이 굵은 3D 검기 + 칼날 전방(상대) 방향 + 단검 허리 납도 + Vec3 일괄

형락님 실기 제보: ① 1인칭 스윙 때 칼이 조준점을 가르지 않고 우하단 밖으로 ~0.3초 사라짐 ② 3D 참격 호가 조준점 한참 위 하늘에 얇고 흐린 파란 선만 스침 ③ 도적 단검이 대검 크기로 등에 대각선 납도돼 배낭을 관통 ④ `"무기들도 칼날이 상대방으로 가야해"`(1인칭·3인칭 스윙 모두) ⑤ 일부 스킬 넉백·도약·끌어당김의 3-double `setDeltaMovement` 잠재 무시 버그.

### ① 1인칭 평타 모션 (`FirstPersonSwingRenderer.java`)
- 키프레임 표 19개(한손검·대검·단검/쌍도·창·둔기·지팡이 × 3~4단)를 **눈높이 기준 역산**으로 전면 교체.
  - 들어올림 → 중앙 타격 → 여운 순서로 아이템 중심이 화면 오른쪽/왼쪽 → 조준점 중앙 → 반대쪽을 스윕하고, 타격 순간 칼끝이 조준점 중앙(NDC 거리 max 0.01)에 닿는다.
  - 활성 스윙 구간의 **칼날(+y)이 정면(-z, 상대 방향)을 향한다** — 정면 성분 0.76~0.91(타격 순간 0.82~0.91). 이전에는 정면 성분 0.0~0.18로 칼날이 위/옆을 향했다.
  - 무기군별 각도·궤적·속도 차별화: 한손검 대각 2연+올려, 대검 큰 가로/내려/올려, 단검 빠른 교차+찌르기+역교차, 창 찌르기/휩쓰기, 둔기 내려찍기/쓸기, 지팡이 넓은 쓸기/대각/전방 방출.
  - 아이템이 카메라 뒤로 넘어가지 않도록 모든 키프레임 4코너 z ≤ −0.31 확인.

### ② 3인칭 칼날 방향 교정 (`CombatRenderHelper.java`)
- `applyHandTransform` 에서 현재 팔(`ModelPart.xRot/yRot/zRot`) 기준틀을 계산해, 무기 칼날(+y)이 모델 정면(-z = 상대)을 향하도록 `Quaternionf.rotationTo` 최소 회전을 건다.
  - `bladeAim(style, …)` — idle(정면 0.90)/guard(0.95)/parry(0.98)/swing(들어올림 0.74~0.86 → 중앙 타격 0.95~1.0 → idle 복귀) 블렌드. 모든 목표 정면 성분 ≥ 0.74.
  - `aimKeys(style, stage, arm, itemId, kind)` — 대검(가로/내려/올려), 쌍도(1·2타 교차·양손 찌르기·X자 반대 대각), 단검(베기/역베기/찌르기), 도끼창·창(찌르기/휩쓰기), 둔기·망치(내려찍기/휩쓰기), 지팡이·마도서·부적·부채·염주·방울(쓸기/대각/방출), 한손검(검방·부적검) 모두 팔별로 지정.
- 원래 팔 스윙 자세·콤보·가드는 유지하고 손에 든 아이템의 블레이드 축만 상대 방향으로 보정한다.

### ③ 3D 검기 — 눈높이·조준점 정중앙 통과 + 굵은 고대비 3겹 (`RaksFxRenderer.java` · `RaksFx.java` · `generate_combat_fx.py`)
- **원인**: 서버가 보낸 y(발+1.12)+0.46 = 눈높이 보정은 맞았지만, `drawSlash` 가 시선 정중앙 위에 원호 **중심**을 두고 반지름 R 원호를 그려, 원호가 조준점에서 각반지름 R 만큼 위로 떠 있었다. 또 텍스처 밝은 띠가 리본 폭의 10~20%뿐이라 얇게 보였다.
- **수정**:
  - `emitSwing` 이 `y = eyeY(p)` (눈높이·앉기 높이 반영)를 보내고 렌더러는 `oy = y` 그대로 사용.
  - `slashBand` — 원호 중심을 `A − up'·rMid` 로 옮겨 리본 한가운데가 **조준점(A, NDC 0,0)을 정확히 관통**하게 한다. 깊이 `d = 1.70 + R*0.32` → 화면 각반지름 30~40°, 수직 베기는 화면 상하 ±0.9까지 크게 가로지른다.
  - `slash_arc.png` 재생성(1024×256) — V 0.08~0.50 알파 0.83~0.94 의 두꺼운 백색-핫 코어+본체 플레이트, V 0.62까지 0.63, 끝은 뾰족하게.
  - 3겹 레이어: **어두운 고대비 테두리**(halo) → **무기군 대표색 본체** → **백색 발광 코어**, 두께는 `RaksFx.slashArc` 가 wk 별 `inner`(대검 0.34 · 둔기 0.32 · 한손검 0.42 · 창/지팡이 0.48 · 단검 0.50)로 넘긴다.
  - 팔레트: 한손검 은청(0x5FC2FF) · 대검 금/진홍(0xFF9A2E·0xE03A32) · 단검 보라/청록 X(0xA45CFF·0x3CE8D0) · 창 금빛 스파이크 · 둔기 황토 충격파 · 지팡이 청록/보라(0x3FE8D8·0xB58BFF).
  - 찌르기(`drawThrust`)는 시선 축에 눕던 1px 평면을 **카메라 정면 빌보드** 스파이크(어두운 테두리→색→백색 코어+별빛+확산 링)로 교체 — 조준점 중앙에 붙는다.

### ④ 도적 단검·쌍도 허리 옆(사이드 벨트) 납도 + 배낭 Z 오프셋 (`CombatRenderHelper.java`)
- **단도(DAGGER)·쌍도(DUAL)**: 등 대각선(scale 2.6~3.0) → 허리 양옆(오른쪽 x −0.33 / 왼쪽 x +0.33 · y 0.80 · z 0.10)에 실사이즈(단도 0.88 / 쌍도 0.80), `Rx 62°`(아래-뒤 사선, 수평에서 28° 기울짐)+`Ry ±135°`(몸 옆·뒤 코너로 돌려 뒤에서 보는 3인칭에서도 칼날 면이 보이며 허리에 밀착)인 `sideItem`.
- **등 납도 무기(대검·창·지팡이·활·마도서·부적·부채 등)**: 크기·기울기 유지 + `hasBackpack(player)`(CuriosApi 리플렉션으로 `getEquippedCurios()` 검사 · 갑옷/보조손 폴백) 이면 `BACKPACK_Z = 0.17` 만큼 뒤로 빼 배낭 관통 최소화.

### ⑤ `setDeltaMovement(a, b, c)` 3-인자 전수 Vec3 정정
- `RpgSkill_Server_v1.js`(방패 돌진·파쇄 도약 넉백/도약) · `RpgSkillTier_Server_v1.js`(liftTarget·대지 분쇄·용암 일섬 등 5곳) · `RpgBossSpore_Server_v1.js`(knockFrom) · `RRPG_Server_v1.js`(공허 구제)에 `setVelocity(e, vx, vy, vz)` 헬퍼 추가 → `e.setDeltaMovement(new Vec3(...))` (+ `setMotion` 폴백).
- `pack/kubejs/` 전체 주석 제외 스캔 결과 **3-인자 호출 0건**. QA 목(rpgskill_qa·boss_spore_qa·rrpg7_qa·rrpg_qa)의 `setDeltaMovement` 목도 Vec3 인자를 해석하도록 갱신.

### 검증
- `mods-src/raks_mobs/build.py` 재빌드 성공(수정 후 jar 4.84 MB · class 32 · resource 100).
- `combat_motion_qa/run_qa.py` **14/14 ALL PASS** — 기존 13 + `blade aim · sheath · Vec3`(1P 칼날 정면 min 0.76 · 타격 칼끝 조준점 거리 max 0.01 · 3P bladeAim/rotationTo · 단검 허리 sideItem · 배낭 Z 0.17 · 아크 눈높이+중앙 3겹 · Vec3 3인자 0건) · deps audit 필수 누락 0.
- `rpgskill_qa` 1400 checks ALL PASS · `boss_spore_qa` 2060 checks ALL PASS · `audit_qa/run_all.py` **9/9 ALL PASS**.
- 미리보기: `/workspace/downloads/RRPG_평타검기_단검허리납도_미리보기.png`.

## 10) 2026-12-25 4직업 Lv.5 스킬 16종 전용 고퀄 3D 이펙트 (RaksFx)

형락님 요청: **"모든직업 5렙스킬에 저런 이펙트 구현해서 만들어봐"** (참고 영상: 거대한 청록 360° 회전 참격 호 · 하늘에서 꽂히는 다중 기둥 + 충격파 링 · 전방 얼음 결정 폭발 + 눈꽃 서리 파동) +
**"스킬은 우리만에 정해진거로하고 이펙트들 구현을 저렇게하는거야"** → 스킬 효과·데미지·범위·쿨타임·메커니즘은 무변경, 시각 이펙트만 RaksFx 가산 3D 파이프라인으로 구현.

### ① `mods-src/raks_mobs` — RaksFx 확장 (FX_LV5 = 30, kind 0..15)
- `client/fx/RaksFx.java`: `lv5(kind, x, y, z, yawDeg, radius, durMs, delayMs, color, color2, aux)` (전부 double · Rhino 안전) · `Fx` 필드 `kind/color2/aux` 추가 · `MAX_LV5 = 48` 동시 상한 + `trimLv5()` · `durMs 160~5000ms` 자동 만료(기존 prune 경유) · `lv5Count()`.
- `client/fx/RaksFxRenderer.java`: `drawLv5` 16종 스킬별 렌더러 + 신규 헬퍼 3종 `lv5Pillar`(수직 빛기둥) · `lv5Spiral`(나선 리본) · `lv5Ring`(360° 회전 참격 링 — `lv5_slash_ring.png` 둘레 이음새 없음). 기존 `slashRibbon`·`camQuad`·`planeQuad`·`discRot`·`fan` 재사용.
- 텍스처 9종 (`textures/fx/lv5_*.png` · `tools/generate_lv5_fx.py`): snowflake · crystal · pillar · slash_ring · rune_circle · talisman · fissure · ribbon · arrow (흰색 RGB + 알파 → 정점 틴트).

| kind | 스킬 id | 이름 | 구성 3D 레이어 (색) |
|---|---|---|---|
| 0 | `w_sweep` | 넓게 베기 | 360° 회전 참격 링 5겹(청록 역회전·황금·진홍·백색 코어) + 전방 128° 대참격 리본 + 상승 나선 검기 2줄 + 지면 링 + 파편 10 |
| 1 | `w_quake` | 대지 가르기 | 하늘 15칸→지면 거대 검광 기둥(외피+백색 심) + 착탄 섬광 + 충격파 링 3중 + 방사형 균열 9 + 대지 기둥 6 + 스파크 8 |
| 2 | `w_guard` | 방패 태세 | 회전 마법진 2겹 + 돔 위도 링 4·경선 8 + 방패 문장 + 결계 펄스 2 + 상승 입자 12 (2.3초) |
| 3 | `w_roar` | 전투의 함성 | 높이 3단 확산 포효 링 + 화염 오라 기둥(진홍→황금) + 12방향 광선 + 중앙 폭발 2겹 + 스파크 10 |
| 4 | `r_poison` | 독 칼날 | 대상까지 맹독 찌르기 스파이크(세로·가로 교차) + 백색 코어 + 타격 섬광 + 독 장막 링 2 + 낙하 독 방울 10 |
| 5 | `r_shadow` | 그림자 이동 | 출발: 암자색 수축 기둥·링·나선 / 도착: 그림자 잔상 기둥 3 + 청백·보라 이중 나선 + 확산 링 (2패킷 · 도착 20ms 지연) |
| 6 | `r_dance` | 난도질 | 보라/청백 3연 교차 참격 호(기울기 +0.62/−0.62/0.05 · 2타 독빛 잔상) + 지면 링 + 스파크 9 |
| 7 | `r_focus` | 전투 집중 | 회전 단검 10자루 링(2중 반경) + 12방향 수렴 광선 + 지면 링 2 + 집중 오라 기둥 (1.3초) |
| 8 | `a_volley` | 연속 사격 | 에메랄드/금빛 화살 광탄 3발 순차(0/90/180ms) — 교차 평면 화살 + 궤적 리본 + 촉 별빛 + 발사 섬광 |
| 9 | `a_pierce` | 관통 사격 | 전방 관통 빔(교차 평면) + 바람 나선 리본 2줄(6바퀴 정·역회전) + 촉 별빛 + 출발 충격 링 |
| 10 | `a_rain` | 화살비 | 목표 마법진 + 하늘 소프트 광주 + 파도별 화살 기둥(파도 수 = skill.hits) + 착탄 섬광 + 지면 충격파 링 3중 |
| 11 | `a_trap` | 덩굴 덫 | 에메랄드 덩굴 나선 6줄 + 뿌리 균열 7 + 지면 링 2 + 중심 폭발 + 잎 입자 14 |
| 12 | `m_fire5` | 화염 폭발 | 화염 구체 3겹 + 화염 기둥(외피+백열 심) + 충격파 링 2 + 회전 화염 마법진 + 불똥 14 |
| 13 | `m_ice` | 얼음 창 | 전방 70° 콘 얼음 결정 16조각 + 눈꽃 결정 12 + 서리 파동 링 2 + 콘 지면 서리 + 전방 결정 첨탑 6 + 한기 섬광 |
| 14 | `m_talisman` | 빛의 부적 | 빛 부적 카드 3장(±14° 비행·회전·글로우·글리프) + 궤적 리본 + 정화 링 2 + 반짝임 8 |
| 15 | `m_ward5` | 강화 결계 | 회전 마법진 3겹 + 수호 돔 위도 5·경선 10 + 6각 빛기둥 6 + 경계 펄스 + 상승 입자 16 (2.4초) |

### ② KubeJS — 스킬 id 기준 라우팅 (기존 tier/base 연출 대체)
- `server_scripts/RpgSkill_Server_v1.js` `tryCast`: `executeSkill` 동기 실행 동안 `S.fxSrv.castSid = skill.id` 심고 직후 `''` 로 제거.
- `server_scripts/RpgSkillFx_Server_v1.js`: `API.castSid` 슬롯.
- `server_scripts/RpgSkillTierFx_Server_v1.js`: `LV5_IDS` 16종 · `LV5_KIND` · `LV5_COL` · `lv5Fx`/`lv5Emit`/`lv5Send` · 채널 `rpg:lv5fx`. `emit` 래퍼가 `castSid` 가 Lv.5 16종이면 `lv5Emit` 로 보내고 기존 tierEmit/base emit 을 스킵(사운드는 스킬별 5~6종 새 세트 · fxFlash/shakeNear 유지). `phase === 'tick'` 무시 · `kubejs:rrpg`/`kubejs:rrpg_boss` 전용 · 생활 월드 100% OFF · 32블록 안 RRPG 플레이어에게만 전송. 신규 함수명은 `fx*` 가 아니게 해 tier_qa 25스킬 사운드 세트 수집(25)을 보존.
- `client_scripts/RpgSkillLv5Fx_Client_v1.js` (신규): `rpg:lv5fx` 수신 → 차원 게이트 → `RaksFx.setDim` + `RaksFx.lv5(kind, x, y, z, yaw, radius, dur, delay, color, color2, aux)`. 클램프(kind 0..15 · radius 0.5..40 · dur 160..5000 · delay 0..3000 · aux ±360) · raks_mobs 미설치 시 조용히 무시.
- 좌표 규약: 지면 고정 스킬은 발밑 y, 조준 사격(8·9·14)은 눈 높이 y + aux=pitch, `r_poison` 은 대상 중심 + yaw=시전자→대상, `m_ice` aux=콘 각도 70°, `a_rain` aux=파도 수.

### ③ 검증
- `mods-src/raks_mobs/build.py` 재빌드: `pack/mods/raks_mobs-1.0.0.jar` 4,150,822 B · class 66 · resource 234 (기존 몹·갑옷 32종·물고기·쌍도 모션 자산 100% 보존, lv5 텍스처 9종 추가).
- `lv5_skill_fx_qa/run_qa.py` **ALL PASS** — 정적 140 + 서버 QuickJS 314(16종 라우팅·좌표·게이트·tryCast 16종 통합) + 클라 QuickJS 223 + 모드 없음 안전 + 미리보기.
- `audit_qa/run_all.py` **9/9 PASS**.
- 미리보기: `/workspace/downloads/RRPG_4직업_Lv5스킬_3D이펙트_미리보기.png` (2400×2330 · 4직업×4스킬 16카드 · 코드 기반 3D 시뮬레이션 렌더).
- 인게임 육안 확인은 서버·클라 재시작 후(코드·QA 기준).
