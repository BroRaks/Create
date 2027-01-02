# ⚔️ Epic Fight 21.18.0 + WoM + Sword Soaring + Cinematic Cataclysm 반영 (2026-12-25)

> 형락님 지시: **"호환충돌검사하지말고 바로 넣어줘"** · **"생활에서 구조물추가나 자연으로 무기 얻거나 조합으로 만들거나 할수없게막고 JEI도 막고"** · **"몹들도 다 기본 바닐라몹들이고"** · **"생활월드에서는 Epic Fight 전투모드 아예못쓰게하고"** · **"우리꺼 모션다빼버리고 이펙트도 다빼버리고"** · **"Epic Fight 회피기 Alt 키로 지정해두고"** · **"생활에서는 1도 영향없게해"** · **"물론 생활월드는 아무것도 사용못하고 / 모험에서만"**
> `main` only · 릴리즈 태그 없음 · Modrinth 공식 파일 sha1 일치 확인.

## 1) 추가한 모드 jar (`pack/mods/` 130 → 136)

| 파일 | 크기 | 모드 ID | 비고 |
|---|---:|---|---|
| `epic-fight-21.18.0-mc1.21.1-neoforge.jar` | 9,094,263 B | `epicfight` | Modrinth `vu3NZ5Ma` / `1iMaJrgO` |
| `WeaponsOfMiracles-2.0.178.jar` | 20,941,584 B | `wom` | Modrinth `weapons-of-miracles` `9A6sb3T8` |
| `sword_soaring-21.14.2.5-mc1.21.1-neoforge.jar` | 18,536,024 B | `sword_soaring` | Modrinth `epic-fight-sword-soaring` `IUHijzQc` |
| `invincible-21.15.8.2-mc1.21.1-neoforge.jar` | 245,153 B | `invincible` | Modrinth `epic-fight-invincible-lib` `kQ8bnlol` (필수 의존) |
| `cinematiccataclysm-1.0.1-1.21.1.jar` | 70,727 B | `cinematiccataclysm` | Modrinth `1WAsDg6d` / `ZHoI7B98` (L'Ender's Cataclysm 3.17+ / FDLib 의존) |
| `fdlib-1.0.9-1.21.1.jar` | 973,335 B | `fdlib` | Modrinth `fdlib` `eGbrbFqp` — Cinematic Cataclysm 필수 의존성 |

- Epic Fight · WoM · Sword Soaring · Invincible 이 모두 요구하는 추가 필수 의존성은 없다(각 `neoforge.mods.toml` 전수 확인 — `epicskills` 하드 의존 없음).
- NeoForge 요구 `[21.1.219,)` ≤ 팩 NeoForge `21.1.268` ✓.

## 2) 설정 (`pack/config/`)

- **`entityculling.json`** — Cinematic Cataclysm 컷신 5종(`cinematiccataclysm:maledictus_cutscene`, `scylla_cutscene`, `ignis_cutscene`, `ancient_remnant_cutscene`, `leviathan_cutscene`)을 `entityWhitelist` + `tickCullingWhitelist` 에 추가(EntityCulling 1.12.3 기본값 전체 포함).
- **`epicfight-common.toml`** — `loot.skill_book_mob_drop_chance_modifier=-100`, `loot.skill_book_chest_drop_chance_modifier=-100`, `default_gamerule.globalStun=false`, `initialMode=0`(Mining), `epicDrop=false`, `canSwitchPlayerMode=false`, `hasFallAnimation=false`(낙뎀 착지 경직 OFF · 2026-12-29).
- **`epicfight-client.toml`** — `show_target_indicator=false`, `health_bar_show_option="NONE"`, `mine_block_guide_option="NONE"`, `enable_target_entity_guide=false`, `camera_auto_switch=false`, `show_epicfight_attributes=false`, `camera.camera_mode="DISABLED"` → 생활 월드에 Epic Fight HUD 오버레이(스태미나 바·락온·무기 스킬 게이지·체력바) 없음.
- **`wom.toml` / `wom-client.toml`** — `spawnStrongerMobs=false`, `strongerMobsDropEmeralds=false`, `strongerMobsMoreEXP=false`, `skeletonMoreMelee=0` (클라: `boosted_mob_over_distance`·`mob_drop_emerald_over_health`·`mob_more_xp_over_health`·`skeleton_melee=false`·`skeleton_mele_percentage=0`).

## 3) 데이터팩 (`pack/kubejs/data/`)

- **Epic Fight 무기 capability** — `kubejs/capabilities/weapons/`:
  - `warrior_sword` → `epicfight:greatsword` (impact 2.8 · max_strikes 4)
  - `novice_wooden_sword` → `epicfight:sword` (impact 1.0 · max_strikes 2)
  - `rogue_dagger`, `crescent_twin_daggers` → `epicfight:dagger` (일반 dagger 수치)
- **바닐라 몹 Epic Fight 패치 OFF** — `minecraft/epicfight_mobpatch/<몹>.json` `{"disabled": true}` 25종 (zombie · creeper · enderman · skeleton · wither_skeleton · stray · zombified_piglin · zombie_villager · husk · spider · cave_spider · iron_golem · vindicator · evoker · witch · drowned · pillager · ravager · vex · piglin · piglin_brute · hoglin · zoglin · ender_dragon · wither). `player` 는 제외.

## 4) KubeJS 스크립트

### 새 파일
- `server_scripts/CombatAddonRecipeBlock_Server_v1.js` — `epicfight · wom · sword_soaring · invincible · cinematiccataclysm · fdlib` 조합법 전면 제거(mod 필터 + output 정규식 — Epic Fight 네더라이트 승천은 레시피 ID 가 `minecraft:` 라 output 필터가 잡는다).
- `server_scripts/CombatAddonDropBlock_Server_v1.js` — `LivingDropsEvent` 에서 같은 네임스페이스 드롭 전부 제거(Epic Fight 스킬북 · WoM 무기 드롭 포함).
- `client_scripts/CombatAddonJeiHide_Client_v1.js` — JEI 에서 같은 네임스페이스 아이템 전면 숨김(`@ns` + `/^ns:/`).
- `server_scripts/CombatAddonRuleBlock_Server_v1.js` — 서버 시작 시 위 게임룰 강제(이미 `epicfight-common.toml`/`wom.toml` 기본값도 OFF).
- `server_scripts/RpgEpicMode_Server_v1.js` + `client_scripts/RpgEpicMode_Client_v1.js` — Epic Fight 플레이어 모드 강제/연동:
  - 생활 월드: 항상 `VANILLA`(Mining) — 0.5초 틱마다 재검사, `toVanillaMode(true)` 로 되돌림.
  - RRPG · 보스 차원: `` ` `` 토글(`RpgLevel.cli.vanillaHotbarMode()`)과 동기화 — **일반 모드(핫바 열림) = Mining**, **전투 모드(핫바 닫힘, 기본) = Epic Fight Battle**. `rpg:epic_mode {mining:0|1}` 패킷 → `EpicFightCapabilities.getServerPlayerPatch(p)` → `toEpicFightMode(true)` / `toVanillaMode(true)`.
- `client_scripts/CombatAddonKeys_Client_v1.js` — 새 모드 키바인드 전부 `key.keyboard.unknown` (2026-12-31 부터 `key.epicfight.dodge` 의 왼쪽 Alt 예외도 제거 — 기존 옵션에 left.alt 로 저장돼 있으면 unknown 으로 풀고 저장).

### 수정 / 삭제
- `pack/options.txt` — Epic Fight 15 · Invincible 4 · Sword Soaring 5 · FDLib 1 키매핑 추가(전부 `key.keyboard.unknown` · 2026-12-31 dodge 도 unknown).
- `server_scripts/RpgModSpawnBlock_Server_v1.js` + `pack/config/incontrol/spawn.json` — 기본 월드 자연 스폰 차단에 `wom` 추가(InControl 규칙 2개 동반).
- **삭제(자체 플레이어 전투 모션·평타 이펙트)**: `server_scripts/RpgCombatMotion_Server_v1.js`, `client_scripts/RpgCombatMotion_Client_v1.js`, `server_scripts/RpgWeaponFx_Server_v1.js`, `client_scripts/RpgWeaponFx_Client_v1.js`.
- `client_scripts/RpgHud_Client_v1.js` — `combatMotionClient` 가 없으면 회피 아이콘을 그리지 않는다(2026-12-31 부터 RRPG 회피는 자체 구르기/스텝 스킬 + 왼쪽 Alt — §8).

## 5) `raks_mobs` (재빌드 4,193,785 B · class 55 · resource 239 · **+2 mixin**)

### 제거(자체 플레이어 전투 모션·스윙·납도·평타 트레일)
- Java 삭제: `FirstPersonSwingRenderer` · `CombatMotionClient` · `CombatRenderHelper` · `CombatHitstop` · `CombatRenderEvents` · `WeaponTrail` · `CombatStyle` · `RaksCombatSfx` · `MinecraftMixin`.
- `PlayerModelMixin` → 물고기 양손 번쩍 자세만 유지 / `ItemInHandLayerMixin` → 낚시 3D 물고기만 유지 / `GameRendererMixin`(RrpgGrassPass) 유지 / `JobArmorHookMixin` 유지.
- `RaksFx` — `slashArc · hitFlash · hitFlashVisual · hitClass · shockRing · critSpark · parryFlash · clearTrail` 및 `FX_SLASH/FX_HITFLASH/FX_SHOCKRING/FX_CRITSPARK/FX_PARRY/WC_*` 제거. `RaksFxRenderer` — 평타 참격(`drawSlash`/`drawThrust`/`slashBand`/`slashPivot`)·검선 트레일(`drawWeaponTrail`/`trailBand`/`trailAlphaMax`) 및 `trail_edge.png`·`trail_streak.png` 삭제.
- **보존**: 보스 2종(포자 군주·삼두 흑요석 드래곤) `slamTrail`/`slamImpact`/`teleSquare`/`beamStrike`/`impact*`/`tele*`/volley/포탈, Lv.5 스킬 `lv5` 20종(이펙트가 재사용하는 `slash_arc.png`·`thrust_spike.png`·`parry_ring.png`·`shock_ring.png`·`crit_spark.png`·`slashRibbon` 유지), 몬스터 8종, 허수아비, 3D 갑옷(`JobArmorHookMixin`), 낚시 3D 물고기 22종 + 양손 번쩍, `RrpgGrassPass`.

### 추가
- `mixin/WomLootBlockMixin` — `reascer.wom.world.loot.WOMChestLootTables.modifyVanillaLootPools` 취소(바닐라 상자에 코드로 주입되는 wom 루트 차단).
- `mixin/WomSkillLootBlockMixin` — `reascer.wom.world.loot.WOMLootDropTables.SkillLootDrop` 취소.

## 6) 검증
- `raks_mobs` 빌드 성공 (`python3 mods-src/raks_mobs/build.py`).
- `KJ_PACK=epicfight_work/Create/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (rhino parse 184 · redecl · block-scope var · lint · events · ids · channels · load smoke client 109 / server 117).
- 실제 게임 런타임(전투 모드 전환·HUD 표시·mixin 적용)은 아직 미검증 — 실기 확인 필요.

## 7) 낙하 데미지 착지 경직 OFF (2026-12-29 · 형락님 제보 "낙뎀 맞으면 epic Fight 모드때문인지 제자리에 안 움직여지고 멈추네")

### 원인 (Epic Fight 21.18.0 `epic-fight-21.18.0-mc1.21.1-neoforge.jar` 실제 바이트코드)
- `VanillaEntityEventHooks.onCalculateDamagePre` (NeoForge `LivingDamageEvent.Pre`) — `damageSource.is(DamageTypes.FALL) && finalDamage > 1.0f && EpicFightGameRules.HAS_FALL_ANIMATION` 이면 `entitypatch.playAnimationSynchronized(Animations.BIPED_LANDING, 0.0f)`.
  - `Animations.BIPED_LANDING` = `new LongHitAnimation(0.03f, "biped/living/landing", biped)` (`assets/epicfight/animmodels/animations/biped/living/landing.json`, 길이 `0.8333s`).
  - `LongHitAnimation` 은 `stateSpectrumBlueprint` 에 `TURNING_LOCKED=true · MOVEMENT_LOCKED=true · INACTION=true · COMBO_ATTACKS_DOABLE=false · SKILL_EXECUTABLE=false · HURT_LEVEL=2`(0 ~ `Float.MAX_VALUE`) + `STOP_MOVEMENT · REMOVE_DELTA_MOVEMENT · FIXED_HEAD_ROTATION` 속성을 건다.
  - 클라 `ControlEngine.inputTick` 이 `playerpatch.getEntityState().movementLocked()` 동안 이동 입력(`xxa/zza`·점프·스프린트)을 0으로 지우고, `ActionAnimation.tick` 이 `REMOVE_DELTA_MOVEMENT` 로 수평 Δ 이동을 0으로 만든다 → **낙뎀을 받으면 착지 자세로 제자리에 멈춤**.
- 같은 게이트를 쓰는 두 번째 경로: `MixinEntity.setOnGroundWithMovement` → `LivingEntityPatch.onFall(...)` → `isAirborneState() && HAS_FALL_ANIMATION` 이면 같은 `BIPED_LANDING` 재생.
- 게임룰 `hasFallAnimation` 은 Epic Fight 기본값 **true** (`EpicFightGameRules.HAS_FALL_ANIMATION`, 동기화 true). 제작자 공식 안내도 "fall damage stunning 은 `/gamerule hasFallAnimation false`" (Epic-Fight/epicfightmod#1956).
- 다른 모드 점검: `wom` · `sword_soaring` · `invincible` · `block_factorys_bosses` · `fdbosses` · `cinematiccataclysm` · `raks_mobs` 는 낙하 경직을 따로 걸지 않는다(Epic Fight `FallEvent`/`StunType.FALL` 구독 없음 — `sword_soaring`·`block_factorys_bosses` 는 바닐라 `LivingFallEvent` 만 사용).

### 수정
- `pack/config/epicfight-common.toml` → `[default_gamerule] hasFallAnimation = false` (새 월드 기본값 · `config/*-client.toml` 이 아니므로 패처가 기존 유저 파일도 갱신).
- `pack/kubejs/server_scripts/CombatAddonRuleBlock_Server_v1.js` RULES 에 `['hasFallAnimation', 'false']` 추가 → `ServerEvents.loaded` 마다 `/gamerule hasFallAnimation false` (**기존 월드는 level.dat 에 true 가 저장돼 있어도 서버 시작 때 다시 false**).
- 전투 피격 스턴(`StunType.SHORT/LONG/KNOCKDOWN/HOLD/NEUTRALIZE`)·무기 공격 모션은 이 게임룰을 타지 않음 → **100% 유지**. 낙뎀 피해 수치 자체는 바닐라 그대로다.

## 8) 2026-12-31 Epic Fight 자체 Alt 회피 OFF → 왼쪽 Alt = 자체 구르기/스텝 스킬 키

> 형락님: **"EF 자체 Alt 회피는 끄고, 왼쪽 Alt를 우리 구르기/스텝 스킬 발동 키로 연결"** · `main` only · 릴리즈 태그/`PATCH_NOTES.txt` 무변경.

- **`client_scripts/CombatAddonKeys_Client_v1.js` (v4)** — `key.epicfight.dodge` 의 `key.keyboard.left.alt` 예외를 없앴다. 다른 Epic Fight 키와 같이 `TARGETS` 에 `defaultKey: key.keyboard.left.alt` 로 들어가 `key.keyboard.unknown` 으로 해제된다. 기존 유저의 `options.txt` 에 `key.keyboard.left.alt` 로 저장돼 있어도 `applyOnce()` 가 unknown 으로 바꾸고 저장한다.
- **`client_scripts/RpgEpicMode_Client_v1.js`** — 생활 월드에서만 회피 키를 막고 모험 차원에서 왼쪽 Alt 로 복원하던 로직 제거. 이제 EF 자체 회피 키는 복원하지 않는다(왼쪽 Alt 는 자체 회피 스킬 키).
- **`pack/options.txt`** — 기본값 `key_key.epicfight.dodge` 를 `key.keyboard.unknown` 으로 변경(새 설치에도 Alt 회피 없음).
- **`client_scripts/SkillTab_Client_v1.js`** — 왼쪽 Alt(`GLFW_KEY_LEFT_ALT` = 342)를 자체 **구르기(`evade_roll`) / 스텝(`evade_step`)** 발동 키로 연결.
  - **조건**: 모험 월드(`kubejs:rrpg` · `kubejs:rrpg_boss`) 정확히, GUI/채팅 닫힘(`mc.screen == null`), 생존·비관전(`isAlive` · `isDeadOrDying` · `isSpectator` 가드), 기존 스킬 키와 같은 바닐라 핫바 모드(백틱 키 토글) 게이트.
  - **발동**: 지금 투자(Lv.1 이상)한 회피 스킬을 기존 `skilltab:cast { skill, slot, key:'L-Alt', dir }` 로 보낸다. `dir` 은 누른 순간 눌린 WASD(`forward` · `backward` · `left` · `right`, 없으면 `''` = 바라보는 방향). 슬롯에 장착돼 있으면 그 슬롯 번호, 아니면 0.
  - **엣지/안전**: `InputEvent$Key` 는 `GLFW_PRESS`(action=1)만 · 꾹 눌러도 `GLFW_REPEAT`/tick 폴링 유지 중에는 재발동 없음 · 누름 엣지는 접수(`requestEvadeByAlt`)만 하고 같은/다음 틱(≤50ms)에 1회 flush(그 사이 Alt+Tab·다른 키·마우스·창 포커스 상실이면 조합으로 취소, WASD 는 유지) · InputEvent 와 tick 폴백이 겹쳐도 150ms 디바운스로 1회 · Shift/Ctrl/Super 조합 키는 건너뜀 · 마우스 버튼은 무시 · GUI 열림 무시.
  - **미발동**: 생활 월드(overworld 등) 완전 no-op · Lv.0(미습득) 무해 스킵 · 사망/관전자/GUI 열림 미발동.
  - **기존 경로**: 지정 슬롯 키 발동은 그대로. 왼쪽 Alt(342)는 회피 전용으로 슬롯 키 발동에서 제외.
  - 자세한 내용은 `docs/skill-tab.md` §11 · QA `alt_evade_qa/run_qa.py`.
- **검증** — `KJ_PACK=/workspace/repo/pack/kubejs python3 /workspace/audit_qa/run_all.py` → **9/9 ALL PASS** · QuickJS 하네스 `alt_evade_qa/run_qa.py` ALL PASS (CombatAddonKeys 12+3 · SkillTab_Client Left Alt 64 검사 — dodge 해제 unknown · 모험 월드 Left Alt → `skilltab:cast` + `dir` · 생활 월드/GUI/Lv.0/연타/Alt+Tab 조합 미발동 · 기존 슬롯 키 회귀). 실기 게임 확인은 재시작 후 필요.

## 9) 2026-12-31 Epic Fight 공격 애니메이션 자동 전진(루트 모션) 제거

> 형락님: **"그리고 epic Fight 모드때문에 때릴때 앞으로 걸어나가는거 안걸어나가지게해줘"** → `"그래"` 승인 · `main` only · 릴리즈 태그/`PATCH_NOTES.txt` 무변경 · 새 채팅 명령어 없음.

### 원인 (Epic Fight 21.18.0 `epic-fight-21.18.0-mc1.21.1-neoforge.jar` 실제 바이트코드 `javap -c -p`)
- 모든 `ActionAnimation` 계열은 매 틱 `ActionAnimation.tick`(= `AttackAnimation.tick` → `ActionAnimation.tick`) / `linkTick` → `ActionAnimation.move(patch, accessor)` → `validateMovement(...)` → **`getCoordVector(patch, accessor)`** → `((LivingEntity) patch.getOriginal()).move(MoverType.SELF, vec)` 로 애니메이션 좌표만큼 플레이어를 직접 민다(자체 속도·deltaMovement 무관).
- `getCoordVector` 를 선언한 클래스는 jar 전체에서 **`ActionAnimation` · `ComboAttackAnimation` 둘뿐**이고, `ComboAttackAnimation.getCoordVector` 도 `super(AttackAnimation → ActionAnimation)` 를 먼저 호출한다 → `ActionAnimation.getCoordVector` RETURN 한 곳만 후킹하면 `AttackAnimation` 계열 전부(`ComboAttackAnimation` · `DashAttackAnimation` · `AirSlashAnimation` · `MountAttackAnimation` · `RangedAttackAnimation` · `DatapackAttackAnimation` · WoM 등 무기 공격 모션)를 덮는다.
- `epicfight-common.toml` · `epicfight-client.toml` 에는 이를 끄는 옵션이 없다(코드 상수).
- `DodgeAnimation`(구르기 `roll_forward` · 스텝 `step_forward` 등 §8 구르기/스텝 브리지 모션)은 `ActionAnimation` 직속이고 `AttackAnimation` 이 아니다 → 이번 필터에 걸리지 않는다.

### 수정 (`raks_mobs` · class 103 → 107 → **2027-01-02 115**)
- **`mixin/EpicFightAttackNoMoveMixin`** (`raks_mobs.mixins.json` common `mixins` 등록 · `@Pseudo` · `@Mixin(targets = "yesman.epicfight.api.animation.types.ActionAnimation", remap = false)`)
  - `@Inject(method = "getCoordVector(Lyesman/epicfight/world/capabilities/entitypatch/LivingEntityPatch;Lyesman/epicfight/api/asset/AssetAccessor;)Lnet/minecraft/world/phys/Vec3;", at = @At("RETURN"), cancellable = true, remap = false)` · 핸들러 `raks_mobs$adjustRootMotion` → `EpicFightAttackNoMove.adjustCoord(...)` (2027-01-02 개명 · descriptor 동일)
  - 반환 `Vec3` 의 **수평(x, z)만 0** 으로 바꾼다 — **y(수직)는 그대로 보존**.
  - 2027-01-02: `DodgeAnimation` 은 명시적으로 통과(절대 막지 않음) + `raks_mobs:dodge_motion` 배율을 수평에 곱함.
- **`compat/EpicFightAttackNoMove`** — 판정 담당(전부 클래스 이름 상속 체인 + 리플렉션, `ClassValue`/`ConcurrentHashMap` 캐시). `adjustCoord` 가 단일 진입점.
  - **공격 규칙 (2027-01-02 형락님 "w누르고 공격하면 공격전진 있어야함")** — ① 애니메이션이 `AttackAnimation` 또는 하위 ② 패치가 `PlayerPatch` 또는 하위(`ServerPlayerPatch` · `AbstractClientPlayerPatch` · `LocalPlayerPatch`) ③ 원본이 `kubejs:rrpg` 또는 `kubejs:rrpg_boss` 일 때만:
    - **W(전진 키) 누름 → 원래 벡터 그대로(전진 공격)** · **W 안 누름 → 수평(x, z)만 0(제자리 공격)**.
    - W 판별은 EF 가 이미 동기화하는 `PlayerPatch.dx/dz` 를 리플렉션으로 읽는다 — `LocalPlayerPatch` 는 `dz = LocalPlayer.zza`(`MixinLocalPlayer`) · `ServerPlayerPatch`/원격 `AbstractClientPlayerPatch` 는 `dx ← CPUpdatePlayerInput.strafe()`(=zza) (EF 21.18.0 은 패치 종류마다 dx/dz 이름이 뒤바뀌어 있어 구분해 읽는다). 클라이언트 전용 클래스 참조 0 → DEDICATED_SERVER 안전.
  - 통과(무변경): `DodgeAnimation`(구르기·스텝 — 2027-01-02 부터 명시 제외 + 배율만 적용) · 공격이 아닌 `ActionAnimation`(예: `GuardAnimation`) · 몹/보스 패치(`HumanoidMobPatch` 등) · 생활 월드(overworld · nether · end · 그 외 모든 차원) · 이미 수평 0 인 좌표.
  - 공격 판정(`AttackAnimation.attackTick` · `hurtCollidingEntities` · 피해)은 전혀 건드리지 않는다.
- **2027-01-02 회피기 EF 실제 모션** — `EpicFightAnimBridge.playDodgeAnimation(ServerPlayer, animId, modelYRot, scale)` 신설 + `raks_mobs:dodge_motion` S2C 페이로드(`DodgeMotionPayload` · `EpicFightDodgeMotion`). 자세한 내용은 아래 §10·`docs/skill-tab.md` §10.

### 검증
- `python3 /workspace/ef_nomove_qa/run_qa.py` (2026-12-31 기준 62/62 — W 규칙 이전 하네스) → 2027-01-02 는 **`python3 /workspace/roll_ef_qa/run_qa.py` 61/61 ALL PASS** (EF 바이트코드 근거 · jar/믹신/브리지 · KubeJS 정적 · **Java 하네스 66/66**: W 없음 수평 0·y 보존 / W 있음 전진 유지 / 로컬·서버·원격 dx·dz 매핑 / DodgeAnimation 통과·배율·y 보존 / 생활월드·몹·안전) + **`python3 /workspace/roll_ef_qa/server_qa.py` 149/149 ALL PASS** (KubeJS QuickJS: Lv.1~5 scale·방향 yaw·tp 없음·폴백 tp·쿨·마나·무적) + `python3 /workspace/mixin_audit_work/audit.py` **27 믹신 문제 0** + `KJ_PACK=/workspace/repo/pack/kubejs python3 /workspace/audit_qa/run_all.py` **9/9 ALL PASS**.
- **인게임 미검증(서버·클라 재시작 후 실기 필요)**: 모험 월드에서 W 없이 공격 = 제자리 · W 누르고 공격 = 전진 · 구르기/스텝(왼쪽 Alt)이 EF 회피기처럼 4방향으로 굴러가고 Lv.1~5 거리만큼 부드럽게 이동하는지 · 타인 화면 동기화 · 생활 월드 무영향.

## 10) 2027-01-02 회피기 EF 실제 모션 + 공격 W 전진 규칙 (→ 아래 §11 에서 EF 정식 DodgeSkill 전환으로 대체됨)

> 형락님: **"그리고 구르기가 구르는 모션도없고 그냥 순간이동방식임"** · **"Epic Fight 모드 회피기 처럼 굴러야함"** · **"w누르고 공격하면 공격전진 있어야함"** · `main` only · 릴리즈 태그/`PATCH_NOTES.txt` 무변경.

### 원인 (Epic Fight 21.18.0 `javap -c -p` 확인)
- `ServerPlayerPatch.playAnimationSynchronized` → `handleAnimationPayload` → `sendToAllPlayersTrackingMe` → `PacketDistributor.sendToPlayersTrackingEntity` → `ChunkMap$TrackedEntity.broadcast(seenBy)` — 그런데 `TrackedEntity.updatePlayer` 가 `player == entity` 면 즉시 return 하므로 **시전자 본인은 seenBy 에 없다 → 본인 클라에 SPAnimatorControl 이 가지 않는다**. EF 정식 회피기(`DodgeSkill`)는 클라가 `LocalPlayerPatch` 로 먼저 로컬 재생하지만, 서버 단독 호출인 브리지는 본인 재생이 빠졌다.
- EF 루트 모션(`ActionAnimation.move → getCoordVector → LivingEntity.move`)은 클라 패치에서만(`PlayerPatch.shouldMoveOnCurrentSide = isLogicalClient`) 적용된다 → 본인 모션이 없으니 이동 0, 650ms 뒤 KubeJS 보정 tp만 남아 순간이동처럼 보였다.
- 이전 좌우 구르기는 `wom:biped/skill/roll_left|right` 를 썼지만 EF 자체 회피기는 `roll_forward/backward` 2종 + `setModelYRot` 회전(±90°)으로 4방향을 처리한다(`gatherArguments`).

### 수정
- **`raks_mobs`** (class 107 → 115 · jar `6,485,165 B`)
  - `EpicFightAnimBridge.playDodgeAnimation(player, animId, modelYRot, scale)`: ① `raks_mobs:dodge_motion`(추적자+본인) ② `playAnimationSynchronized(acc, 0f)`(서버 애니 + 추적자 브로드캐스트) ③ `SPAnimatorControl(PLAY, acc, patch, 0f)` 를 본인에게 `PacketDistributor.sendToPlayer` ④ `patch.setModelYRot(rot,true)`(→ `SPModifyPlayerData.setPlayerYRot`, 추적자+본인 · EF `DodgeSkill.executeOnServer` 와 같이 애니메이션 뒤). 모험 월드·생존·비관전·EPICFIGHT 모드·등록 애니메이션만 true.
  - `network/DodgeMotionPayload` (`raks_mobs:dodge_motion` · entityId/scale/durationMs) + `compat/EpicFightDodgeMotion`(클라 entityId 별 배율 · 2.6초 만료) + `RaksMobs.registerPayloads` 등록.
  - `compat/EpicFightAttackNoMove.adjustCoord`: `DodgeAnimation` → 수평 × 배율(y 보존) / `AttackAnimation` → W 누르면 유지·아니면 수평 0 / 그 외 무변경. 믹신 `EpicFightAttackNoMoveMixin` 은 `adjustCoord` 호출로 변경(descriptor 불변).
- **`server_scripts/RpgSkill_Server_v1.js` `castEvade`**: 방향별 EF ID(roll_forward/backward · step_forward/backward) + `evadeModelYaw`(left −90 · right +90) + `scale = moved ÷ EF 원본거리`(roll_forward 3.52 · roll_backward 3.50 · step_forward 1.342 · step_backward 1.344) → `playDodgeAnimation`. EF 재생 시 서버 tp 없음(`EVADE_TP_PENDING`·`evadeTpTick` 제거). ~~EF 미가동 시 기존 `evadeTeleport` 폴백~~ → **2027-01-02 아래 §11 에서 `evadeTeleport`·`fxEvade` 완전 삭제**. 무적·쿨·마나·안전 경로 판정은 그대로.
- **`client_scripts/*` 변경 없음** — 회피 발동(왼쪽 Alt → `skilltab:cast` + `dir`) 그대로.

### 검증
- `python3 /workspace/roll_ef_qa/run_qa.py` **61/61 ALL PASS** · `python3 /workspace/roll_ef_qa/server_qa.py` **149/149 ALL PASS** · `python3 /workspace/mixin_audit_work/audit.py` **27 믹신 문제 0** · `KJ_PACK=/workspace/repo/pack/kubejs python3 /workspace/audit_qa/run_all.py` **9/9 ALL PASS**.
- **인게임 미검증**: 서버·클라 `raks_mobs-1.0.0.jar` 교체 + **재시작** 후 확인 필요(위 §9 인게임 목록 + 회피 모션).


## 11) 2027-01-02 (1.5.83 피드백) 회피기 = Epic Fight 정식 DodgeSkill 전환 · 파티클·텔레포트 폴백 삭제 · 공허 낙하 가드

> 형락님(1.5.83 인게임): **"구르기가 아직도 스킬로 나간다"** · **"파티클나오면서"** · **"텔레포트해"** · **"구르면 공허아래로도 떨어진다"**
> → 형락님(방향 전환): **"너왜 Epic Fight 에있는 구르기 안쓰고 직접만들어쓰냐?"** · `main` only · 릴리즈 태그/`PATCH_NOTES.txt` 무변경.

### 1.5.83 에서 스킬(파티클+텔레포트)로 나가고 공허로 떨어지던 원인 (1.5.83 `63d0030` 파일·줄)
- `pack/kubejs/server_scripts/RpgSkill_Server_v1.js` (1.5.83):
  - `playEvadeMotion`(1876~1878 부근): `!EPIC_ANIM || typeof EPIC_ANIM.playDodgeAnimation !== 'function'` 이면 **조용히 `false`** · `EPIC_ANIM.playDodgeAnimation(...)` 예외도 `catch (eEfPlay) { return false }` 로 사유를 버렸다.
  - `castEvade`(1908~1915 부근): `efPlayed = playEvadeMotion(...)`; `if (!efPlayed) { if (!evadeTeleport(...)) return false }` → 브리지가 `false` 를 돌려주면(구버전 jar·브리지 초기화 실패·`evadeAnimId` 가 `''` 등) **곧바로 `evadeTeleport`(서버 `tp`)** 가 실행됐고, 실행 여부와 무관하게 `fxEmit(p, base, 'cast', …)` 가 `RpgSkillFx_Server_v1.js` `fxEvade`(먼지 고리·나선 잔상·RIPTIDE/SWEEP 소리)를 재생했다 → 사용자가 본 "스킬 파티클 + 순간이동".
  - `evadeTeleport`(1852~1867): `server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' x y z yaw pitch')` — **차원이 `kubejs:rrpg` 로 하드코딩**. 보스 차원(`kubejs:rrpg_boss`)에서 구르면 목적지 차원이 `kubejs:rrpg` 로 바뀌어 같은 좌표의 rrpg 쪽(보스 아레나 좌표 — 섬·공허일 수 있음)으로 끌려가 **공허로 떨어졌다**. 또 `castEvade` 의 안전 경로(`isOpenCell`)는 발·머리 칸의 "공기 여부"만 봐서 **바닥이 없는 공허 위 좌표도 통과** → 섬 가장자리를 향한 구르기는 공허 위로 텔레포트했다. EF 모션 경로도 수평 루트 모션이 공허 위로 이동하면 그대로 떨어졌다(지면 검사 없음).
- 브리지(`EpicFightAnimBridge.playDodgeAnimation`)의 모든 `false` 는 사유 없이 끝났고 로그도 남지 않아 KubeJS 가 왜 폴백으로 갔는지 알 수 없었다.

### 수정 (자작 회피 제거 → EF 정식 DodgeSkill)
- **`pack/kubejs/server_scripts/RpgSkill_Server_v1.js`**
  - `castEvade` · `evadeTeleport` · `evadeAnimId/evadeDirOf/evadeDirVec/evadeModelYaw/playEvadeMotion` · `EVADE_EF_ANIM/EVADE_EF_NAT/EVADE_EF_YAW` · `EPIC_ANIM` 로드 전부 **삭제**. `executeSkill` 의 `evade_roll`/`evade_step` 분기는 단축키 발동을 막고 "왼쪽 Alt(Epic Fight 회피 키)로 발동해요" 안내만.
  - **`syncEvadeEfSkill(p)`** 신설 — EF `EpicFightCapabilities.getServerPlayerPatch(p)` → `patch.getSkill(SkillSlots.DODGE)` → `setSkill(epicfight:roll | epicfight:step | null)` (투자: `raks_skill_lv_evade_roll` ≥1 → roll · `_evade_step` ≥1 → step · 없으면 비움) + `addLearnedSkill` + `SPChangeSkill`(본인 `sendToPlayer(createSyncPacketToLocalPlayer)` · 추적자 `sendToAllPlayerTrackingThisEntity(createSyncPacketToRemotePlayer)`). `applySkillBatch` 성공 직후 · `resetSkills` 직후 · `ServerEvents.tick` 20틱마다(플레이어 전원) 실행.
  - **`onEfDodgeCast(ev)`** 신설 — `EpicFightEventHooks.Player.CAST_SKILL` 구독자(`JavaAdapter(DefaultEventSubscription)` · 이름 `raks_rrpg_evade_cast` · 우선순위 10 — 생활 월드 차단 `raks_living_dodge_block`(0) 보다 먼저). 서버 패치(`!isLogicalClient`) · `kubejs:rrpg`/`rrpg_boss` · `epicfight:roll`/`epicfight:step` · `ev.isExecutable()` 인 경우에만 동작:
    - Lv < 1 → 취소+안내
    - 쿨타임(`raks_skill_cd_<id>`, `atLevel` 쿨타임) 중 → 취소+"쿨타임 N초 남았어요"
    - 마나 부족(구르기 30 · 스텝 15) → 취소+"마나가 부족해요 …"
    - EF 기력(`getConsumption()`: roll 4 · step 3) 부족 → 취소+"기력이 부족해요" (EF `canUse` 가 스태미나를 먼저 차감하는 것을 막는다)
    - 통과 → `setMana(마나-비용)` · `setCooldown(eff)` · `EVADE_IFRAME[uuid]=now+round(iframeTicks×50)` · `EpicFightDodgeMotion.broadcastScale(p, 목표거리÷원본거리, 2600)` (roll 3.52 · step 1.342 기준, Lv.1~5 그대로) → EF 가 애니메이션·yaw·루트모션·무적을 원본대로 실행.
  - `tryCast` 실패 문구: 회피 스킬의 "왼쪽 Alt 로 발동해요" 안내를 일반 "발동하지 못했어요" 로 덮지 않는다.
- **`pack/kubejs/server_scripts/RpgSkillFx_Server_v1.js`** — `fxEvade` 삭제, `emit()` 의 `evade_roll`/`evade_step` 은 즉시 return(파티클·소리 0).
- **`pack/kubejs/client_scripts/SkillTab_Client_v1.js`** — 왼쪽 Alt 자작 발동(요청/엣지/디바운스/`skilltab:cast` 전송/`evadeDirFromKeys`) 전부 삭제. InputEvent$Key 는 왼쪽 Alt 를 가로채지 않고 그대로 EF 로 넘긴다. 슬롯 단축키로 Alt 가 쓰이지 않게 하는 가드만 유지.
- **`pack/kubejs/client_scripts/CombatAddonKeys_Client_v1.js` (v5) · `pack/options.txt`** — `key.epicfight.dodge` 를 TARGETS(해제)에서 빼고 ASSIGN `key.keyboard.left.alt` 로 옮긴다(비어 있던 기존 유저 옵션도 왼쪽 Alt 로 채움 · 유저가 바꾼 다른 키는 유지). `RpgEpicMode_Client_v1.js` 의 생활 월드 `blockDodgeKeyForLiving()` 호출 제거(생활 월드는 EF 모드 자체가 VANILLA 라 회피기 발동 불가).
- **`raks_mobs`** (class 115 → 114 · jar `6,482,579 B`):
  - `bridge/EpicFightAnimBridge.java` **삭제**(KubeJS 에서 유일한 사용처였던 회피가 EF 정식 경로로 바뀜).
  - `compat/EpicFightDodgeMotion.broadcastScale(ServerPlayer, double, int)` 신설 — `PacketDistributor.sendToPlayersTrackingEntityAndSelf(player, new DodgeMotionPayload(id, scale, ms))`. 클라 `applyOnClient` · `scaleFor` · `EpicFightAttackNoMove.applyDodgeScale`(DodgeAnimation x·z 배율, y 보존) 그대로 사용.
  - `mixin/EpicFightAttackNoMoveMixin` — `DodgeAnimation` 이면 `raks_mobs$guardVoidEdge` 추가: RRPG 모험 차원의 플레이어 목표 지점 아래(0.1·0.6·1.1칸) 발판 · 발·머리 높이 벽 · 유체가 전혀 없으면 그 틱 수평 루트 모션을 0 으로 (모션·y·회전은 그대로). 반칸·1칸 단차는 통과, 절벽·공허로만 가지 않는다. 공격 애니메이션 W 전진 규칙(`filterHorizontal`)은 변경 없음.

### 검증
- `python3 /workspace/rollres_native_qa/server_qa.py` **155/155 ALL PASS** (QuickJS: CAST_SKILL 훅 등록 · DODGE 슬롯 장착/초기화/동기화 · roll/step Lv.1~5 마나·쿨·무적 ms·scale · 쿨타임/마나/기력/미투자 취소 · notExecutable·생활월드·클라 무간섭 · hotkey 경로 차단 · 서버 명령 0건)
- `KJ_PACK=/workspace/repo/pack/kubejs python3 /workspace/audit_qa/run_all.py` **9/9 ALL PASS** · `python3 /workspace/mixin_audit_work/audit.py` — `EpicFightAttackNoMoveMixin` OK(디스크립터 일치)
- `python3 mods-src/raks_mobs/build.py` 통과 (JDK 21 · class 114 · resource 353)
- **인게임 미검증**: 서버·클라 `raks_mobs-1.0.0.jar` 교체 + **서버 재시작**(클라도 같은 jar·재접속) 후 ① 왼쪽 Alt 구르기/스텝이 EF 정식 회피기 모션·이동으로 나가는지 ② 파티클·순간이동 없음 ③ 섬 가장자리·보스 차원에서 공허로 떨어지지 않는지 ④ 쿨·마나·무적 Lv.1~5 ⑤ 생활 월드·일반 모드에서 발동 안 함.
