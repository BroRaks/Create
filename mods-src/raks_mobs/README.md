# raks_mobs 1.0.0 — RRPG 전용 독자 몹 (숲 곰·멧돼지는 2026-12-26 Naturalist로 교체되어 제거) + 마을 NPC + 훈련 허수아비 (NeoForge 1.21.1 + GeckoLib 4.9.6)

> **Credit: BlockverseStudio (Free release, non-commercial modification allowed)**
> `red_sporeling` · `brown_sporeling` · `training_dummy` 의 모델·텍스처·애니메이션은
> BlockverseStudio 무료 배포 *Mush Warrior (FREE)* · *Wooden Dummy* 를 GeckoLib 4.9.6 형식으로
> 변환한 것이다(비상업 개조 허용 · 크레딧 표기 필수).

| 엔티티 ID | 이름 | 히트박스 | 특징 |
|---|---|---|---|
| `raks_mobs:brown_sporeling` | 갈색 포자쟁이 | 0.65 × 0.95 | 소형 포자 근접 몹 · 중립/반격(맞으면 때린 상대만 반격) |
| `raks_mobs:red_sporeling` | 붉은 포자쟁이 | 0.90 × 1.45 | 중형 독버섯 몹 · 플레이어 선공 + 독 부여 |
| `raks_mobs:spore_lord` | 균사체 포자 군주 | 3.50 × 5.80 | 거대 보스 · `Player.class` 전용 타겟 · MAX_HEALTH 16,000 · 넉백 완전 면역 · 「균사체 공포 기사왕」 |

| `raks_mobs:town_npc` | 모험가 마을 주민 | 0.62 × 1.95 | 마을 NPC 6인방(역할별 모델) · 무적·고정 |
| `raks_mobs:training_dummy` | 훈련용 나무 허수아비 | 0.80 × 2.20 | 훈련장 DPS 표적 · 무적(체력 1,000,000 회복) · 피격 시 `damaged` 애니 · Credit: BlockverseStudio |
| `raks_mobs:tri_obsidian_dragon` | 삼두 흑요석 드래곤 | 6.0 × 5.8 | OP 명령어 전용 테스트 보스 · MAX_HEALTH 30,000 · ARMOR 10 · 넉백 면역 · 1페이즈 근접/포격(DragonFireball 3발) · 보스방 포탈 없음 |
| `raks_mobs:skeleton_warrior` | 해골 전사 | 0.75 × 1.95 | 검은숲(3구역) 근접 전사 · 선공 · 14본 22큐브 128×128 아틀라스(본체+검+버클러) · 돌진(`charge`) · 베기(`slash` triggered) · 버클러 막기(`begin_block`→`block` · 정면 피해 55% 경감 · 누적 피해로 방패 파괴 `block_destroy` · 종료 `block_stop`) |
| `raks_mobs:forest_guardian` | 숲의 수호자 | 1.4 × 3.0 | 검은숲(3구역) 원거리 궁수(5두 히드라) · 선공 · 43본 49큐브 128×128 · 적정 거리(7~15블록) 유지 스트레이핑(`strafe`) · 화살(`fire`/`strafe_shoot`) · 조준(`aim_up`)→화살 폭우 3발(`rain_shot`) |

- 5종 모두 `Monster` 상속 + `GeoEntity` (바닐라 껍데기 0%). 사운드는 25종 전부 자체 합성 OGG (좀비·피글린·철골렘 소리 0%).
- **하이디테일 3D 리뉴얼 (2026-12-24)**: 5종 전부 GeckoLib 3D 큐브 모델을 전면 재조각하고 면별 UV(`uv`/`uv_size`) 아틀라스 · `256×256`~`512×512` 입체 음영 도트 텍스처 · 발광 `_glowmask.png` 레이어를 적용했다. `RaksMobsClient` 의 모든 렌더러에 `AutoGlowingGeoLayer` 가 붙어 눈·포자·코어·룬·아가미가 어둠 속에서도 빛난다.
- 바닐라 흰 이름표 차단: `shouldShowName()=false` + 클라 `RenderNameTagEvent` DENY (`client/NameTagHider.java`).
- 보스 `MAX_HEALTH 16000`: `RangedAttribute.maxValue` 상한(1024)을 모드 로드 시 확장. KubeJS 가상 HP(`raks_boss_hp`) 비율 동기화는 그대로 연동.

## ⚔️ RRPG 독자 전투모션 · 납도 · 3D 참격 · 저스트 패링 (2026-12-24, `kubejs:rrpg` · `kubejs:rrpg_boss` 전용)
- Better Combat / Combat Roll / Player Animation Lib 제거에 맞춰 `raks_mobs` 가 전투 모션 렌더러를 겸한다.
- **3인칭 자세·모션** (`CombatRenderHelper` + 믹스인 3개): 스타일 14종(대검·쌍도·단검·방패·지팡이·마도서·부적·법구·부채·염주·종·활·도끼창) 별 파지·스윙. 양손 대검 ×1.50, 쌍도 교대, 도끼창 ×1.68.
- **비전투 자동 납도**: 마지막 전투 6.5초 뒤 등에 매기(대검 −38° · 지팡이 +34° · 쌍도 X 교차 · 활); 공격·가드 순간 즉시 발도(`combat.unsheathe`).
- **고해상도 3D 참격 이미지 5종** (`textures/fx/`, `RaksFx`): `slashArc` 휘어지는 참격 아크(1024×256) · `hitFlash` · `shockRing` · `critSpark` · `parryFlash` — 바닐라 파티클 대체.
- **사운드 5종 추가**(총 30종): `combat.parry`(금속 클랭) · `combat.guard`(둔탁) · `combat.unsheathe`(발도) · `combat.step`(가벼운 스텝 바람) · `combat.dodge`(천 스침+바람+착지).
- **히트스톱** `CombatHitstop`(패링 시 로컬 80ms · 최대 150ms).
- **회피기 — 왼쪽 Alt · 4방향 (2026-12-24)**: `CombatMotionClient.onDodge(eid, kind, dir, dur)` — 스텝(kind 0 · 260ms) · 구르기(kind 1 · 420ms). `CombatRenderHelper.applyDodgeTransform`(RenderLivingEvent.Pre/Post 짝) — 구르기는 진행 방향으로 전신 360° ease-in-out 회전(앞·뒤 = 좌우축, 좌·우 = 전후축), 스텝은 루트 회전 없이 낮은 드롭만. `applyDodgeLimbPose` — 구르기는 팔다리를 접은 웅크림, 스텝은 상체 8~12° 숙임 + 양다리 넓게 벌린 애슬레틱 사이드 스텝 + 양팔 균형 가드 + 감속 착지. 무적 프레임·쿨타임·임펄스는 KubeJS 서버(`RpgCombatMotion_Server_v1.js`) 담당.
- 생활 월드(오버월드·네더·엔더)에서는 모두 OFF — 바닐라 마크 그대로.
- 검증: `combat_motion_qa/run_qa.py` 11/11 · `audit_qa/run_all.py` 9/9.

## ⚔️ 4종 무기 평타 콤보 + 한손/양손 자세 + 가로 베기 + 칼날 밀착 트레일 + 타격감 (2026-12-25)
- **한손검 / 양손검 분기** — `CombatStyle.isTwoHandedSword(itemId)`(`warrior_sword` + 이름이 대검 계열) · `CombatStyle.comboLenOf(style, itemId)`.
  - 양손검(2H) 대기: 가슴 앞 양손 수직 가드(`armR(-1.40,-0.60,0.55)` · `armL(-1.40,0.60,-0.55)`, tmp/gs_790) · 평타 **2타** X자 대각(① 왼쪽 대각 상단→오른쪽 하단 ② 오른쪽 대각 상단→왼쪽 하단).
  - 한손검(1H · 검방 포함) 대기: 오른손 한 자루만(왼손 바닐라 0) · 평타 **3타**(① 오른→왼 가로 ② 왼→오른 가로 ③ 위→아래 내려치기) · 3인칭 `handScale` 1.00(양손검 1.50 유지).
  - 단검(역수) **2타**: ① 왼쪽 대각 상단→대각 아래 내려꽂기 ② 오른쪽 대각 상단→대각 아래 내려꽂기 (aim 의 up 성분이 +면 칼날은 아래).
  - 쌍도(crescent) **2타**: ① 깊게 상체 비틀어 사선 가로 ② 낮은 자세로 숙여 양팔 뒤로 확 젖히는 반대 대각. 단검·쌍도·양손검은 3타 없음.
- **1인칭 키프레임 재설계** (`FirstPersonSwingRenderer`): `K_SWORD`·`K_SWORD_1`·`K_SWORD_2`(한손검 3타, novice_wooden_sword 기준 view-space 목표 → 오일러 연속 해) · `K_GREATSWORD`·`K_GREATSWORD_1`(양손검 2타) · `K_DAGGER_0/1` · `K_DUAL_0/1`(역수 그립 피벗 유지) · `K_SKILL` / `K_SKILL_2H`(스킬 가로 베기). `weaponClass`: 한손검은 `WC_SWORD`(하늘 트레일) · 양손검만 `WC_GREATSWORD`(주황).
- **스킬 「가로 베기」 모션** — `rpg:combat_motion {act:'skill_swing'}` (`RpgWeaponFx_Server_v1.js` `skillSwing` ↔ `CombatMotionClient.onSkillSwing`): 전사 `whirl_slash` 계열(검 휘두르기·넓게 베기·수호 회전베기·거인 횡베기·화염 거인 베기) 시전 순간 3인칭 `buildSkillKeys`(오른팔 크게 당김→수평 스윕) + 1인칭 `skillKeys`(470/560ms 진행도) · `SKILL_LOCK` 으로 바닐라 스윙 패킷이 모션을 덮어쓰지 않게 차단.
- **얇고 날카로운 칼날 밀착 트레일** — `RaksFxRenderer.drawWeaponTrail` + `textures/fx/trail_edge.png`: 칼끝 밴드 24~36%(꼬리로 갈수록 칼끝 쪽으로 좁힘) 2겹(본체 + 바깥날 백열 코어) · 0bb8a09 의 view-space 1P 샘플 유지.
- **타격감** — 클라 `hit` 패킷에 `wk` 추가 → `RaksFx.hitClass`: 무기군별 히트스톱(한손 32/46 · 양손 52/62 · 단검 18/26 ms) · 카메라 펀치(0.26/0.40 · 0.40/0.56 · 0.14/0.24°) · 흰색 코어 `critSpark` · 레이어 사운드(기존 34종 계약 유지 — `combat.unsheathe` 절기 + `combat.hit` 저음 + 양손검 `combat.parry`·`boss.swing`).
- 검증: `audit_qa` 9/9 · `boss_spore_qa` 2249 · `dragon_boss_qa` 384 · `town_npc_qa` 689 · `lv20armor_qa` 415 ALL PASS · jar 4,250,676 B · resource 241종(기존 240 보존 + `trail_edge.png`).

## 2026-12-24 2차 개편 — 버섯 2종 · 허수아비(BlockverseStudio) · 보스 검 모션 · 스텝 · 검선 · 풀 통과
- **버섯 2종 모델 교체**: `red_sporeling`(14본·19큐브·6애니) / `brown_sporeling`(10본·10큐브·무기 제거+갈색 갓) — BlockverseStudio *Mush Warrior* 변환 자산(64×64 원본 도트). `spawn` 애니메이션 포함.
- **훈련 허수아비 추가**: `raks_mobs:training_dummy` — *Wooden Dummy* 변환(3본·13큐브·`spawn`/`idle`/`damaged`). `TrainingDummy.java` — 체력 1,000,000 · 타격 직후 전량 회복 · 피격 시 `damaged` · 고정/무적/무음. 마을 기존 좀비 허수아비(`RRPG_Dummy_Server_v1.js`)를 교체.
- **보스 대검 모션 수정**: `triggerAnim` 으로 재생 중인 triggered 애니메이션을 상태 함수가 `setAndContinue` 로 덮어쓰던 문제 → `isPlayingTriggeredAnimation()` 이면 `CONTINUE` 반환(`RakMob.animState`). `SporeLord` 는 동기화 `DATA_ATTACK_TICKS` + `playAttackAnim()` 으로 평타·패턴 전조마다 `attack` 모션을 확실히 재생.
- **스텝 모션 개편**: 전신 루트 회전(볼링핀 기울기) 제거 → 루트는 낮은 드롭만, 상체 8~12° 숙임 + 넓은 보폭 다리 + 양팔 균형 가드 + 감속 착지(`CombatRenderHelper.applyDodgeLimbPose`).
- **실시간 「검선」 리본 트레일** (`WeaponTrail` + `RaksFxRenderer.drawWeaponTrail`): 스윙 매 프레임 칼밑동~칼끝을 샘플링해 칼날 뒤를 따라오는 얇은 리본(무기군 색 · `trail_streak.png`). 기존에 스윙이 끝난 뒤 허공에 뜨던 정적 참격 아크(`slashArc`)는 트레일이 켜져 있으면 그리지 않는다.
- **풀떼기 통과 공격**: `GameRendererMixin` + `RrpgGrassPass`(+`RrpgGrassPassEvents`) — `kubejs:rrpg`·`kubejs:rrpg_boss` 에서 비고형 식생(잔디·고사리·꽃·덩굴 등 BushBlock·충돌형상 없음)은 클릭 픽에서 제외 → 풀을 부수지 않고 그대로 통과해 뒤의 몹을 때린다. 생활 월드는 100% 바닐라.

## 5종 모델 요약 (2026-12-24 하이디테일)

| 몹 | 텍스처 | 큐브 / 본 | 모델 구성 | 발광(glowmask) 포인트 |
|---|---|---|---|---|
| `brown_sporeling` | 64×64 | 10 / 10 | BlockverseStudio Mush Warrior 변환(무기·견갑 4본 제거 + 갈색 갓 리텍스처) · 6애니(idle/walk/attack/hurt/death/spawn) | 빈 glowmask |
| `red_sporeling` | 64×64 | 19 / 14 | BlockverseStudio Mush Warrior 변환(검·방패·견갑 포함) · 6애니(idle/walk/attack/hurt/death/spawn) | 빈 glowmask |
| `training_dummy` | 64×64 | 13 / 3 | BlockverseStudio Wooden Dummy 변환 (`bone1/bone2/bone3`) · `spawn`/`idle`/`damaged` | 빈 glowmask |
| `forest_bear` | 64×64 (NEAREST) | 16 / 10 | **v3 저폴리** — 목(칼라) 제거 · 몸통(26×24×21) 앞·위 모서리에 머리(10×10×8) 직결(head∩torso y2.0·z1.5px) · 둥근 귀 2 · 주둥이+아래턱(jaw)+송곳니 2 · 등 털 가시 3 · 다리 7×14×7 × ±9.0 와이드 스탠스 · 짧은 꼬리 · 꼭대기 정확히 48px=3.00블록 | 빈 glowmask(전부 투명) |
| `forest_boar` | 64×64 (NEAREST) | 18 / 11 | **v3 저폴리** — 목(칼라) 제거 · 몸통(16×16×24) 앞·위에 머리(10×8×9) 직결(head∩torso y3.5·z2.0px) · 등 갈기 4가닥(mane 본) · 두꺼운 주둥이+돌출 눈썹 바 · 곡선 엄니 2 · 뾰족 귀 2 · 짧은 다리 5×11×6 · 꼬리 · 꼭대기 정확히 32px=2.00블록 | 빈 glowmask(전부 투명) |
| `spore_lord` | 512×512 | 291 / 11 | 다층 우산형 독버섯 투구 갓(5층, 직경 50px) · 3D 발광 아가미 살 36 · 외곽 프릴 18 · 흰 반점 돌기·아기버섯 · 판금 갑주(어깨 3층·가슴 룬 코어·허리/무릎 보호대) · 3단 찢긴 이끼 망토(cape→cape2→cape3) · 균사체 대검(검신·날·홈·코어·결정 3·크로스가드·픽스처) | 청록 바이저 눈 · 가슴 룬/코어 · 대검 마젠타 코어/보석 · 발광 아가미/갓 반점 · 룬 띠 |

> **숲 곰·멧돼지 v3 (2026-12-24)**: `bearboar_lowpoly_work` 승인본(목 제거 직결 · 숲 곰 좌우 26px 확장)을 `geo/entity/forest_{bear,boar}.geo.json` + `textures/entity/forest_{bear,boar}.png`(+빈 glowmask)로 반영. 애니메이션 5키(`idle`/`walk`/`attack`/`hurt`/`death`)는 본 구성이 같아 기존 파일 그대로. `RaksMobs` 히트박스 = 숲 곰 2.0×3.0(eyeHeight 2.4) · 숲 멧돼지 1.6×2.0(eyeHeight 1.45). `tools/generate_assets.py` 의 forest_bear/forest_boar 생성부는 구(하이디테일) 모델 기준이므로 재실행 시 덮어쓰지 말 것.

### 애니메이션 (`idle` / `walk` / `attack` / `hurt` / `death`)
- **포자쟁이 2종**: 호흡·갓 흔들림·아기버섯/독포자 주머니 출렁임, 콩콩 걷기, 몸통 박치기/덩굴 채찍 공격, 피격, 쓰러짐.
- **숲 곰**: 어깨 호흡·귀 씰룩·꼬리 흔들기, 네 발 걷기, **뒷발로 일어서 앞발 휘두르며 내려찍기**(jaw 포효 포함), 피격, 옆으로 쓰러짐.
- **숲 멧돼지**: 낮게 숨쉬기·킁킁 냄새 맡기·귀/꼬리 떨기, 빠른 걸음, **몸을 낮게 숙이고 갈기를 세워 돌진**, 피격, 쓰러짐.
- **균사체 포자 군주**: 묵직한 호흡 + 망토 3단 세그먼트 위상차 흔들림, 중갑 보행, **대검을 높이 들어 올려 묵직하게 내려찍기**(망토 휘날림·몸통 회전 연동), 피격, 무릎 꿇고 쓰러짐.


## 🐉 삼두 흑요석 드래곤 (`raks_mobs:tri_obsidian_dragon`, 2026-12-24)
- **자산**: `geo/entity/tri_obsidian_dragon.geo.json`(식별자 `geometry.tri_obsidian_dragon` · 55본 · 225큐브) · `animations/entity/tri_obsidian_dragon.animation.json`(idle/walk/fly/attack/hurt/death) · `textures/entity/tri_obsidian_dragon.png`(1024×1024) · `tri_obsidian_dragon_glowmask.png`. `진짜드래곤_3두흑요석_v3_미리보기.png` 승인본 그대로.
- **엔티티** `TriObsidianDragon.java`: MAX_HEALTH 30,000 · ARMOR 10 · ATTACK_DAMAGE 45 · KNOCKBACK_RESISTANCE 1.0 + `knockback()` no-op · `removeWhenFarAway=false` · `dropAllDeathLoot` no-op + `xpReward 0` · Player 전용 타겟 · `attack`/`hurt`/`death` triggered(`isPlayingTriggeredAnimation()` → CONTINUE).
  - 1페이즈: 근접(14블록 전방 콘 물기, 0.8초 전조) + 포격(3두가 각각 바닐라 `DragonFireball` 3발, 6~48블록, 5초 쿨 — 지형 파괴 없음).
- **렌더러** `TriObsidianDragonRenderer.java`: `applyRotations` 뒤 로컬 Z −5.5블록 이동(몸통 중앙 정렬 · 머리 10.8블록 앞 ~ 꼬리 끝 10.8블록 뒤) + `AutoGlowingGeoLayer`.
- **사운드**: `sounds.json` 34종 계약을 유지하려 새 키 없이 기존 `boss.swing`/`boss.slam`/`spore_lord.*`/`combat.hit_crit`를 재사용한다.
- **OP 명령어** (`pack/kubejs/server_scripts/RpgDragonBoss_Server_v1.js`, 권한 2): `/드래곤 소환 [거리 4~48]` · `/드래곤 제거 [전체]` · `/드래곤 정보` · `/드래곤 포격` · `/드래곤소환 [거리]`. 소환 태그 `rrpg_dragon_boss`.
- **보스방 포탈·월드 구조물·보상 없음.** `pack/config/jade/hide-entities.json`에 `raks_mobs:tri_obsidian_dragon` 추가.
- **검증**: `/workspace/dragon_boss_qa/run_qa.py` 126/126 · `boss_spore_qa` 2,060 · `combat_motion_qa` 14/14 · `town_npc_qa` 689 · `audit_qa` 9/9 PASS.

## 🛡️ 4직업 기본 갑옷 3D v2 (원신풍 · 64×64, 2026-12-25)
- 기존 KubeJS 4직업 기본 방어구 **16종**(`kubejs:{warrior,rogue,archer,mage}_{helmet,chestplate,leggings,boots}`)을 **ID·스탯·직업 제한·아이콘 그대로** 두고 착용 3D 렌더만 GeckoLib `GeoArmorRenderer` 로 교체한다.
- 자산: `geo/armor/<job>_armor.geo.json`(표준 8본 · 17/14/15/15큐브) · `textures/armor/<job>_armor.png`(64×64) · `<job>_armor_glowmask.png` — `armor3d_work/v2` 시안과 바이트 동일.
- 연결: KubeJS 방어구는 바닐라 `ArmorItem`(GeoItem 아님)이라 공식 `GeoRenderProvider` 를 못 타므로, `JobArmorHookMixin`(`@Mixin(software.bernie.geckolib.util.InternalUtil.class)`)이 `tryRenderGeoArmorPiece` 머리에서 가로채 `JobArmorGeoRender.tryRender` 로 같은 순서로 렌더하고 `true` 를 돌려준다(바닐라 2D 생략). `JobArmorRenderer`(`GeoArmorRenderer<JobArmorPlaceholderItem>`)가 `AutoGlowingGeoLayer` 를 달고, `prepForRender` 에서 animatable 을 미등록 더미 `JobArmorPlaceholderItem` 으로 바꿔 GeoItem 캐스트를 통과시킨다. 렌더 예외 시 바닐라 2D 로 대체.
- 검증: GeckoLib 4.9.6 `GeoProbe` jar 내부 geo 4/4 OK · `armor3d_apply_qa` 77/77 · `dragon_boss_qa` 384 · `town_npc_qa` 689 · `audit_qa` 9/9 ALL PASS. 상세 `docs/rpg-job-armor-3d.md`.

## 구성
- `src/main/java/com/raks/mobs/` — `RaksMobs`(등록) · `ModSounds`(25종 몹 + 전투 5종) · `entity/*`(5종 + `RakMob` 공통) · `client/*`(GeckoLib 렌더러 + `AutoGlowingGeoLayer` · `RakGeoModel` · `NameTagHider`) · `client/fx/*`(독자 포탈/장판/전투 FX 렌더) · `client/combat/*`(전투모션·납도·회피·히트스톱)
- `src/main/resources/assets/raks_mobs/` — `geo/entity/*.geo.json`(면별 UV) · `animations/entity/*.animation.json` · `textures/entity/*.png` + `*_glowmask.png` · `textures/fx/*` · `sounds/*.ogg` · `sounds.json` · `lang/ko_kr.json`·`en_us.json`
- `tools/generate_assets.py` — 모델·애니메이션·텍스처(glowmask 포함) 생성 + 프리뷰 시트 (`/workspace/downloads/raks_mobs_5종_하이디테일_미리보기.png`)
- `tools/render3d.py` — 프리뷰용 소프트웨어 3D 렌더러 (원근 카메라 · 3점 방향광 · z-버퍼 · 컷아웃 알파 · glowmask 블룸)
- `tools/generate_sounds.py` — 25종 OGG 합성 (ffmpeg libvorbis)
- `build.py` — JDK 21 javac + jar → `pack/mods/raks_mobs-1.0.0.jar`

## 빌드
```bash
python3 mods-src/raks_mobs/build.py
```
- 공식 이름 MC jar(ModDevGradle `createMinecraftArtifacts` 산출 `rename_*_output.jar`) · NeoForge 21.1.268 universal · GeckoLib 4.9.6 · Gradle 캐시의 FML/bus/라이브러리 jar 로 컴파일한다. (가짜 스텁 없음)
- 사전 준비(한 번): ModDevGradle 프로젝트에서 `createMinecraftArtifacts` 실행.

## 2026-12-24 검은숲 신규 2종 (형락님 .bbmodel 변환)
- `raks_mobs:skeleton_warrior` — 「해골 전사」 (`dead-traveler-skeleton` .bbmodel, free 포맷): 14본·22큐브·애니 8종(`idle`·`walk`·`charge`·`begin_block`·`block`·`block_destroy`·`block_stop`·`slash`). 텍스처 3장(본체 128×64 + 검 32×32 + 버클러 32×32) → **128×128 단일 아틀라스(UV 겹침 0)**. `SkeletonWarrior.java` — 돌진(`ChargeGoal`) · 베기(`doHurtTarget`→`slash` triggered) · 방패 막기(`GuardGoal` · 정면 피해 45%만 받음 · 누적 피해 22%로 방패 파괴).
- `raks_mobs:forest_guardian` — 「숲의 수호자」 (`hydra-guardian` .bbmodel, bedrock 포맷): 43본·49큐브·128×128·애니 8종(`rest`→`idle`·`running`→`walk`·`hostile`·`fire`·`strafe`·`strafe_shoot`·`aim_up`·`rain_shot`). `ForestGuardian.java` — 7~15블록 거리 유지 스트레이핑(`StrafeArcherGoal`) · 화살(`fire`/`strafe_shoot`, 0.6초 시점 발사) · `aim_up` 후 화살 폭우 3발(`rain_shot`).
- 두 종 모두 `rrpg_zone_spawn`+`rrpg_zone_3` 태그로 스폰 → `RpgLevel_Server` 구역 레벨(10~14) 자동 스케일. 바닐라 드롭/XP 0 · 이름표 없음 · `jade` 숨김 · lang ko/en 등록.
- 변환 도구·검증 기록: `/workspace/blackforest_work/` (`tools/convert_bf.py`, `tools/build_assets.py`, `tools/validate.py`, `tools/probe/run_probes.sh`, `tools/make_preview.py`).

## 🐟 낚시 3D 물고기 22종 v5 + cm 비례 손 들기 · 양손 번쩍 자랑 (2026-12-25)
- **자산**: `geo/entity/fish_<종>.geo.json` 22 · `animations/entity/fish_<종>.animation.json` 22(`idle`·`swing` 루프) · `textures/entity/fish_<종>.png` 22(64×64 RGBA) + `_glowmask.png` 22(황금 잉어·심해 아귀·용왕의 비단잉어 3종은 실제 발광, 나머지 19종은 빈 투명 — 기존 몹과 같은 규칙). 원본 `/workspace/fish3d_v3_work/v5/assets/raks_mobs/` 와 **바이트 동일**. GeckoLib 4.9.6 `GeoProbe` 22/22 PASS.
- **아이템**: KubeJS `kubejs:fish_<종>` 22종(기존 20 + `fish_swordfish` 황새치·전설 · `fish_shark` 상어·신화). 아이템 등록·NBT(`fish_base`·`fish_size`·`fish_weight`·`fish_tier`)는 KubeJS 그대로, `raks_mobs` 는 읽기만 한다.
- **cm 비례 3D 스케일** (`fish/FishItems.java`): 1m 이하 `worldLen(블록)=clamp(cm/100×2.0, 0.35, 10.0)` (100cm→2.0블록) · 1m 초과 `2.0+(cm/100−1)×1.0` (400cm→5.0블록 · 900cm→10.0블록, 상한 `WORLD_MAX=10.0`) · `S = worldLen / (Lz_px/16)`. 2026-12-29: 4.2 상한에 400cm 가오리·900cm 범고래가 같이 묶이던 것을 풀어 범고래가 가오리의 2배 크기로 보이게 확장. **1인칭은 `FP_WORLD_MAX=7.0블록` · 카메라 거리 최대 `4.4블록` 으로 따로 상한**을 둬 화면을 완전히 가리지 않는다. **땅에 떨어진 물고기(1마리)** 도 `ItemEntityRendererMixin → Fish3DRenderer` 로 같은 월드 크기 3D 모델을 지면에 눕혀 그린다.
- **① 손에 들면 3D 물고기(자동)**: 3인칭은 `ItemInHandLayerMixin → Fish3DRenderer.overrideHeldItem()` 이 바닐라 2D 아이콘 대신 물고기를 머리 위·꼬리 아래로 세워 한 손에 들고(cm 비례), 1인칭은 `RenderHandEvent → handleFirstPerson()` 이 손 앞에 세워 든다(큰 물고기는 손을 앞으로 뻗음). 들자마자 자동으로 이 3D 표시가 나온다.
- **② 양손 번쩍 자랑(우클릭 6초)**: 물고기를 주손에 들고 **우클릭**(스니킹 아님) → 서버 `server/FishShowHandler` 가 120틱(6초) 시작. 진행 중 같은 물고기로 다시 우클릭하면 취소(0.75초 뒤부터). 주손 물고기 변경·버리기·판매·피격·사망·차원 이동 시 자동 취소. 상태는 S2C `raks_mobs:fish_showoff`(entityId·base·sizeCm·weightKg·tier·ticksLeft)로 추적 중인 플레이어+본인에게 동기화.
  - 3인칭: `PlayerModelMixin → FishShowPose` 로 **양팔 −190°·벌림 ±14°·머리 −12°·허리 −4°·다리 ±4°**(0.2초 ease-out) → `Fish3DRenderer.renderShowOff()` 가 머리 위 1.90블록에 물고기를 **cm 비례 스케일 그대로** 들어 올려 좌우로 살짝 흔들며(`swing` 애니) 보여 준다. 시작 0.3초 번쩍 lift.
  - 1인칭: 트로피 뷰 — 들어 올린 물고기를 화면 위쪽에 크게 보여 주고(거리만 크기에 맞춰 물러남) 손에 든 2D 아이콘은 숨긴다.
- 검증: `/workspace/fish3d_v3_work/v5_apply_qa/run_qa.py` 639/639 · `dragon_boss_qa` 384 · `town_npc_qa` 689 · `audit_qa` 9/9 ALL PASS.

## 🎣 커스텀 낚싯대 5종 — 진짜 FishingRodItem (실제 FishingHook 찌 연동, 2026-12-25)
- **아이템** `kubejs:rod_wood`(Lv.1) · `kubejs:rod_bamboo`(Lv.2) · `kubejs:rod_bronze`(Lv.3) · `kubejs:rod_deepsea`(Lv.4) · `kubejs:rod_dragon`(Lv.5) — `fish/RaksRodItems.java` 가 `DeferredRegister.createItems("kubejs")` 로 등록(네임스페이스만 kubejs → 상점·업그레이드·모델 경로 유지). KubeJS `Fishing_Shared_v1.js` 는 이 5종을 더 이상 `StartupEvents.registry('item')` 로 등록하지 않는다(중복 등록 크래시 방지 · `REGISTERED` 목록에는 유지).
- **클래스** `fish/RaksFishingRodItem extends FishingRodItem` — 우클릭 → `new FishingHook(player, level, luck, lureSpeed)` → 찌 비행·낚싯줄·물에 뜸·물거품 접근·찌 잠김(입질)·회수까지 100% 바닐라. 입질 중 우클릭으로 낚아채면 NeoForge `ItemFishedEvent` 가 발화하고 KubeJS `Fishing_Server_v1.js` `onFished` 가 드랍을 취소한 뒤 원신식 장력 미니게임을 연다.
- **입질 대기 보정** `RaksFishingRodItem.lureSpeedTicks()` — `FishingCore.castWaitMs` 표(평균 8.2초 · 하한 1.8초)를 바닐라 평균 입질 틱(400틱)에 맞춘 `lure = clamp(400 − waitMs/50, 0, 560)` + 바닐라 '미끼' 인챈트. 낚싯대 `biteMult`(1.00/0.93/0.86/0.79/0.72) × 미끼 `biteMult`(지렁이 0.90·새우 0.85·황금 0.78 — 보조손 우선, 없으면 인벤 최고 티어) × 비 0.88.
- **강/바다 판정은 찌 위치**: `Fishing_Server_v1.js` `hookWatchTick` 이 찌가 물에 처음 닿은 틱에 `hook.blockPosition()` 바이옴을 `waterKindOf` 로 판정 — 수역이면 "찌가 물에 떴습니다" 안내, 아니면 0.9초 안내 뒤 `hook.discard()`. `onFished` 도 `event.getHookEntity().blockPosition()` 기준이며, 커스텀 5종은 `rodOfPlayer(p)` 로 자기 단계 보정을 받는다(기존 DEFAULT_ROD 하드코딩 제거).
- **모델** `assets/kubejs/models/item/rod_<key>.json`(3D BlockModel 52~105큐브 · `display` 9종 · `overrides cast:1 → rod_<key>_cast.json`) + `textures/item/rods3d/rod_<key>(_fx).png` 64×64. `cast` 판정은 `Fishing_Shared_v1.js` 의 `ItemEvents.modelProperties` 가 5종에 `minecraft:cast` 로 등록(바닐라 `lambda$static$18` 규칙 — 주손 또는 보조손 + `player.fishing != null`).
- **64×64 아이콘** `textures/item/rod_<key>.png` (기존 16×16 대체). **툴팁 2줄**: 아이템 이름 / `Lv.X <이름>` (다른 수치·확률·장력·진행도 문구 0줄 — `rodTooltipLines`).
- 검증: `rod_apply_work/fishing_v2_qa/run_qa.py` 912/912 · `audit_qa/run_all.py` 9/9 ALL PASS · jar 4,198,265 B(항목 296 = 기존 294 + 2 클래스).

## 🐗 숲 멧돼지 반피 이하 유턴 반격 — `BoarEnrageMixin` (2026-12-26 · main only, 릴리즈 없음)
- Naturalist `Boar.isAggro()` = `getHealth() > getMaxHealth()/2` → 반피 이하면 `Boar$BoarAvoidPlayerGoal`(도주 · 우선순위 3)이 켜지고 `Boar$BoarMeleeAttackGoal`(근접 공격 · 우선순위 4)은 그 검사에서 꺼진다.
- `mixin/BoarEnrageMixin`(`@Mixin(targets = "com.crispytwig.naturalist.world.entity.animal.boar.Boar")` · `raks_mobs.mixins.json` main 목록 · defaultRequire 0)이 `isAggro()Z` RETURN 에 주입 — 엔티티 태그 `rrpg_boar_enraged` 가 있으면 항상 true 를 돌려준다 → 도주 목표 OFF · 정품 `BoarMeleeAttackGoal` 돌진/근접 공격 ON · `Boar.aiStep()` 의 `stopBeingAngry()` 차단. Naturalist 미설치 환경에서는 조용히 건너뛴다.
- 태그는 KubeJS `RRPG_MobSpawner_Server_v1.js` 가 모험 차원(`kubejs:rrpg`)의 `rrpg_zone_spawn` 숲 멧돼지에게만 붙인다 — 반피 이하 진입 시 개체당 1회: **50% 즉시 항전**(태그 즉시 · 도주 없음) / **50% 유턴 반격**(1.0~4.5초 무작위 지연 동안 Naturalist 기본 도주 AI → 유턴 후 태그). 한 번 붙은 태그는 NBT 에 남아 영구 유지 — 100% 결국 싸우고 영구 도망 없음. 생활 월드 멧돼지는 무변경.
- 검증: `/workspace/boarturn_qa/run_qa.py` ALL PASS (시뮬 2000개체 + 정적/바이트코드) · `audit_qa` 9/9 ALL PASS · jar 4,093,267 B (class 59 · resource 221).
