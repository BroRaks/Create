# 🎬 RRPG 전투 모션·이펙트 25종 차별화 (2026-12-22)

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
