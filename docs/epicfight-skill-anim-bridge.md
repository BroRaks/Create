# ⚔️ Epic Fight 스킬 모션 브리지 — `EpicFightAnimBridge` (raks_mobs · 2026-12-31)

> 형락님 선택(2026-12-31 선택 카드): **"4. 전 직업 스킬 모션 브리지(raks_mobs)만 먼저 구현하고, 안(A/B/C)은 나중에 선택"**
> `BroRaks/Create` `origin/main` 기반 `1841829` 위 · **main only · 릴리즈 태그/PATCH_NOTES 없음 · 스킬 A/B/C 안 미적용(KubeJS 스킬 구성·`SKILL_WINDOW_EMPTY` 무변경) · 새 채팅 명령어 없음**.

전 직업 스킬이 Epic Fight의 인간형(biped) 애니메이션을 「모션」으로만 동기화 재생할 수 있게 해 주는 정적 브리지다.
호출은 KubeJS 서버 스크립트에서 `Java.loadClass('com.raks.mobs.bridge.EpicFightAnimBridge')`로 한다.
**모험 월드(`kubejs:rrpg` · `kubejs:rrpg_boss`) 밖(생활 월드)에서는 100% no-op + `false`.**

- 클래스: `com.raks.mobs.bridge.EpicFightAnimBridge` (`mods-src/raks_mobs/src/main/java/com/raks/mobs/bridge/EpicFightAnimBridge.java`)
- jar: `pack/mods/raks_mobs-1.0.0.jar` — **6,427,781 B** · class 86(기존 85 + 브리지 1) · resource 352
  - 기존 437개 항목 **바이트 100% 동일 보존** (추가 항목은 `com/raks/mobs/bridge/EpicFightAnimBridge.class` 1개뿐)
- 다른 파일 변경 없음: KubeJS 스크립트·믹신·mixins.json·보스 훅·`RpgHudRenderer.pushLayout/pushHidden`·`raks-xaero-hide`·관전 은신 등 전부 그대로.

## 1. 브리지 공개 API

| 메서드 | 반환 | 설명 |
|---|---|---|
| `isAvailable()` | `boolean` | `epicfight` 모드 로드 + 리플렉션 대상(클래스 4 · 메서드 7) 전부 해석됨이면 `true` |
| `hasAnimation(String animId)` | `boolean` | Epic Fight `AnimationManager`에 **실제 등록된** ID인지 (`epicfight:...` · `wom:...` · `womplus:...` · `sword_soaring:...`). null · 공백 · 256자 초과 · 형식 오류 · 미등록 · 미설치 → `false` |
| `playSkillAnimation(ServerPlayer player, String animId, float convertTimeModifier)` | `boolean` | 모험 월드 한정 · 생존 · 비관전 · **EPICFIGHT 전투 모드**일 때만 `ServerPlayerPatch.playAnimationSynchronized(accessor, convertTimeModifier)` 호출(추적 중인 다른 플레이어 클라이언트까지 동기화). 호출 성공 `true`, 그 외 전부 `false` |

### 실제 Epic Fight 21.18.0 API (javap로 100% 확인 — 추측 없음)

대상 jar: `pack/mods/epic-fight-21.18.0-mc1.21.1-neoforge.jar` (blob sha1 `b7b385ad…`).

```
yesman.epicfight.world.capabilities.EpicFightCapabilities
  public static ServerPlayerPatch getServerPlayerPatch(net.minecraft.server.level.ServerPlayer)

yesman.epicfight.world.capabilities.entitypatch.player.ServerPlayerPatch
    extends PlayerPatch<ServerPlayer> extends LivingEntityPatch<ServerPlayer> extends EntityPatch<ServerPlayer>
  // PlayerPatch
  public boolean isEpicFightMode()      // playerMode == PlayerMode.EPICFIGHT (바이트코드: getstatic EPICFIGHT, if_acmpne)
  public PlayerMode getPlayerMode()     // enum VANILLA / EPICFIGHT
  // LivingEntityPatch
  public <A extends Animator> A getAnimator()
  public void playAnimationSynchronized(AssetAccessor<? extends StaticAnimation>, float)
      // = animator.playAnimation(accessor, convertTimeModifier)
      //   + (서버) new SPAnimatorControl(Action.PLAY, accessor, this, convertTimeModifier) → sendToAllPlayersTrackingMe(...)
      //   → 본인·추적 중인 모든 플레이어 클라가 같은 애니메이션을 재생

yesman.epicfight.api.animation.AnimationManager
  public static <T extends StaticAnimation> AnimationAccessor<T> byKey(String)      // ResourceLocation.parse 후 animationByName.get — 없으면 null (예외 아님)
  public static <T extends StaticAnimation> AnimationAccessor<T> byKey(ResourceLocation)

yesman.epicfight.api.asset.AssetAccessor<O>
  O get()                              // AnimationAccessorImpl.get() — 없으면 onLoad 로 1회 생성
  boolean inRegistry()
  default boolean isPresent() / isEmpty()
```

브리지는 **Epic Fight 타입을 컴파일 타임에 직접 참조하지 않는다**(상수 풀에 `yesman.epicfight.*` 타입 0개 — `javap` 검증).
전부 문자열 + `Class.forName`/`getMethod` 리플렉션이고, 모든 진입점이 `ModList.get() != null && ModList.get().isLoaded("epicfight")`를 먼저 확인한다.
Epic Fight 미설치 · 클래스 로딩 실패 · 예외 어떤 경우에도 절대 밖으로 던지지 않고 `false`만 반환한다(최초 해석 실패 시 1회 `WARN` 로그).

## 2. 동작 규칙 — 생활 월드 격리

`playSkillAnimation`은 아래 순서로 검사하고, 하나라도 걸리면 `false`를 반환한다.

1. `player == null` 또는 `animId == null` → `false`
2. **차원 검사 최우선**: `player.level().dimension().location().toString()`이 `kubejs:rrpg` 또는 `kubejs:rrpg_boss`가 아니면 **즉시 `false`**
   - 오버월드 · 네더 · 엔더 · 기타 모든 차원 = 생활 월드 취급 → **Epic Fight API를 아예 호출하지 않는 완전 no-op**
   - 차원을 읽지 못해도 `false`(안전한 생활 월드 취급)
3. `convertTimeModifier`가 `NaN` / `±Infinity` → `false`
4. `animId` 트림 후 비었거나 256자 초과 → `false`
5. `isAvailable()`이 `false`(Epic Fight 미설치 등) → `false`
6. 플레이어 상태: `!isAlive()` · `isSpectator()` · `isDeadOrDying()` 중 하나면 → `false`
7. `ServerPlayerPatch` null → `false`
8. `patch.isEpicFightMode()`가 `false`(= VANILLA/일반 모드, 핫바 열림) → `false`
9. `patch.getAnimator()` null → `false`
10. `AnimationManager.byKey(animId)` null 또는 `inRegistry()` false → `false`
11. `accessor.get()` null → `false`
12. `playAnimationSynchronized(accessor, convertTimeModifier)` 호출 성공 → `true` (이때 내부적으로 추적 중인 플레이어들에게 `SPAnimatorControl` PLAY 패킷 전송)

> 모험 월드의 일반 모드(핫바 열림 → `RpgEpicMode_Server_v1.js`가 `toVanillaMode(true)` 강제)에서는 재생되지 않는다.
> 전투 모드(핫바 닫힘 → EPICFIGHT, 기본값)일 때만 재생된다.

### ⚠️ 꼭 알아 둘 점 — `AttackAnimation` 계열은 "모션"이 아니라 자체 타격 판정을 갖는다
Epic Fight 바이트코드 확인 결과:
`AttackAnimation.tick` → `isLogicalClient()`일 때 `attackTick` → `onStrike` · `hurtCollidingEntities` → `PlayerPatch.attack(...)` 경로가 있다.
즉 `AttackAnimation` 계열(`AttackAnimation` · `ComboAttackAnimation` · `DashAttackAnimation` · `AirSlashAnimation` · `BasicMultipleAttackAnimation` · `SpecialAttackAnimation` · `UltimateAttackAnimation` · `ExecutionAttackAnimation` · WoM 총기 shoot 계열 등)을 이 브리지로 재생하면,
**그 모션의 타격 타이밍에 Epic Fight 자체 공격(피해)이 함께 발생할 수 있다.**
스킬 피해를 KubeJS가 따로 계산하는 구조라면, 이중 피해를 피하기 위해 아래 카탈로그의 **「순수 모션」**(`StaticAnimation` · `ActionAnimation` · `DodgeAnimation` · `CancelableDodgeAnimation` · `GuardAnimation`)을 고르거나,
공격 모션을 쓸 때는 그 피해가 의도된 것인지 먼저 실기에서 확인해야 한다. (이 경로는 바이트코드로 확인한 것이며 인게임 실측은 아직 하지 않았다.)

그 밖에:
- `epicfight:biped/combat/bow_aim` · `bow_shot` · `crossbow_aim` · `crossbow_shot`은 등록 ID 이지만 **단독 JSON이 없는 멀티파트(하위 애니메이션 조합) `AimAnimation`/`ReboundAnimation`** 이다. `hasAnimation`은 `true`를 주지만 단독 재생 모션으로 쓰기는 부적합할 수 있다.
- `ActionAnimation`/`AttackAnimation`은 `EntityState`(이동 잠금 · 무적 등)를 함께 걸 수 있다. 스킬 중 이동/다른 행동을 열어 둘지는 그 애니메이션 상태에 따라 달라진다.
- `convertTimeModifier`는 Epic Fight `Animator.playAnimation(accessor, float)`의 전환(링크) 시간 보정 배율로 **그대로 전달**한다. `0.0f`이면 애니메이션 기본 링크 시간, 음수도 Epic Fight가 허용하는 값이면 그대로 전달된다(브리지는 NaN/무한대만 거부).
- 이 브리지는 서버 애니메이터(`ServerAnimator`)를 갱신하고 패킷을 보낸다. 클라이언트 전용 코드 · 새 패킷 · 새 믹신은 없다.

## 3. KubeJS 호출 예제

새 채팅 명령어를 만들지 않고, 기존 스킬 시전 훅에서 호출하는 예시다. (아래 코드는 이번 작업에서 KubeJS에 추가하지 않았다 — 안(A/B/C) 매핑 단계에서 쓴다.)

```js
// server_scripts 어딘가 — 서버 스크립트 전역에서 한 번
var EpicAnim = null
try { EpicAnim = Java.loadClass('com.raks.mobs.bridge.EpicFightAnimBridge') } catch (e) { EpicAnim = null }

// 스킬 시전 순간 (예: 기존 스킬 서버 훅 안)
function playSkillMotion(player, animId, linkModifier) {
  if (!EpicAnim) return false
  if (!EpicAnim.isAvailable()) return false                 // Epic Fight 미설치 등 → 스킵
  if (!EpicAnim.hasAnimation(animId)) return false          // 미등록/오타 ID 차단
  return EpicAnim.playSkillAnimation(player, animId, linkModifier || 0.0) // 모험 월드 + EPICFIGHT 일 때만 true
}

// 전사 스킬 예 — 순수 모션(방어 자세) 으로 시전 모션
playSkillMotion(player, 'epicfight:biped/skill/steel_whirlwind_charging', 0.0)
// 도적 스킬 예 — 그림자 스텝(순수 모션)
playSkillMotion(player, 'wom:biped/skill/shadow_step_forward', -1.0)
// 법사 스킬 예 — 지팡이 버스터 모으기(순수 모션)
playSkillMotion(player, 'wom:biped/skill/staff_buster_windup', 0.0)
// 생활 월드에서 호출해도 false · 아무 일도 일어나지 않는다
```

- KubeJS 숫자는 `float` 파라미터로 자동 변환된다(`0.0` / `-1.0` 그대로 전달).
- 같은 플레이어에게 연속 호출하면 Epic Fight가 이전 애니메이션을 `end` 후 링크 전환한다(서버 애니메이터가 처리).
- 반환값이 `false`인 이유를 구분해야 하면 `isAvailable()` · `hasAnimation(id)`를 미리 확인하고, 차원은 기존 KubeJS 차원 판별(`kubejs:rrpg` · `kubejs:rrpg_boss`)로 판단하면 된다.

## 4. 검증된 인간형(biped) 스킬 모션 카탈로그

**추출 방법(전수):** 4개 jar 각각의 애니메이션 등록 클래스(`AnimationManager$AnimationBuilder.nextAccessor(String, Function)` 호출 지점)를 `javap -c -p`로 디스어셈블해
`namespace + ":" + path` ↔ 필드명 ↔ 클래스 타입을 전수 추출하고, `assets/<namespace>/animmodels/animations/<path>.json` 존재 여부를 교차 확인했다.

| jar (namespace) | 등록 ID | JSON 파일 있음 | 그중 biped 등록 | biped + JSON |
|---|---:|---:|---:|---:|
| `epic-fight-21.18.0-mc1.21.1-neoforge.jar` (`epicfight`) | 345 | 323 | 228 | 209 |
| `WeaponsOfMiracles-2.0.178.jar` (`wom`) | 480 | 480 | 367 | 367 |
| `womplus-21.17-1.1.0.jar` (`womplus`) | 111 | 111 | 111 | 111 |
| `sword_soaring-21.14.2.5-mc1.21.1-neoforge.jar` (`sword_soaring`) | 121 | 120 | 68 | 67 |
| **합계** | **1,057** | **1,034** | **774** | **754** |

> JSON 없는 등록 ID: Epic Fight 멀티파트/메타 애니메이션(`bow_aim` · `bow_shot` · `selective` 등) 22개 + `sword_soaring:biped/vatansever/living/vatansever_walk_all`(SelectiveAnimation) 1개.
> 아래 카탈로그는 위 전수 목록에서 **실제 등록 + (가능하면) JSON 파일 존재까지 확인한 123개 대표 ID**만 골랐다. 모든 ID는 `hasAnimation(id) == true` 대상이다.

**읽는 법**
- **순수 모션**: `StaticAnimation` · `ActionAnimation` · `DodgeAnimation` · `CancelableDodgeAnimation` · `GuardAnimation` — Epic Fight 자체 타격 판정 없음(피해는 KubeJS 몫).
- **공격 모션**: `AttackAnimation` 계열 — 위 ⚠️ 참고(자체 타격 경로 존재).
- 「JSON」 열이 `멀티파트(파일 없음)`인 ID는 등록은 됐지만 단독 모션 파일이 없는 메타 애니메이션이다.

### 전사

**순수 모션(자체 타격 없음)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/skill/steel_whirlwind_charging` | `StaticAnimation` | ✓ |
| `epicfight:biped/skill/guard_sword` | `StaticAnimation` | ✓ |
| `epicfight:biped/skill/guard_greatsword` | `StaticAnimation` | ✓ |
| `wom:biped/skill/sword_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/skill/greatsword_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/skill/spear_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/skill/tachi_buster_windup` | `StaticAnimation` | ✓ |
| `womplus:biped/skill/evil_odachi_overheadslash_charge` | `ActionAnimation` | ✓ |
| `womplus:biped/living/evil_odachi_guard` | `StaticAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_storm_start` | `ActionAnimation` | ✓ |

**공격 모션(AttackAnimation 계열 — 자체 타격 판정 주의)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/combat/sword_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_auto2` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_auto3` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_dash` | `DashAttackAnimation` | ✓ |
| `epicfight:biped/combat/greatsword_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/greatsword_auto2` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/greatsword_dash` | `DashAttackAnimation` | ✓ |
| `epicfight:biped/combat/greatsword_airslash` | `AirSlashAnimation` | ✓ |
| `epicfight:biped/skill/greatsword_slam` | `AttackAnimation` | ✓ |
| `epicfight:biped/skill/steel_whirlwind` | `AttackAnimation` | ✓ |
| `epicfight:biped/combat/spear_twohand_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/axe_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/tachi_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/skill/battojutsu_dash` | `AttackAnimation` | ✓ |
| `wom:biped/skill/sword_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/greatsword_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/spear_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `womplus:biped/combat/greataxe_onehand_auto1` | `BasicMultipleAttackAnimation` | ✓ |
| `womplus:biped/combat/evil_odachi_dash` | `BasicMultipleAttackAnimation` | ✓ |

### 도적

**순수 모션(자체 타격 없음)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/skill/guard_dualsword` | `StaticAnimation` | ✓ |
| `wom:biped/skill/dualsword_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/skill/satsujin_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/skill/shadow_step_forward` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/shadow_step_backward` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/shadow_step_left` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/shadow_step_right` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/enderstep_forward` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/enderstep_backward` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/enderstep_left` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/enderstep_right` | `CancelableDodgeAnimation` | ✓ |

**공격 모션(AttackAnimation 계열)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/combat/dagger_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_auto2` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_auto3` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dash` | `DashAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_airslash` | `AirSlashAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dual_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dual_auto2` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dual_auto3` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dual_auto4` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/dagger_dual_dash` | `DashAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_dual_auto1` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_dual_auto2` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_dual_auto3` | `ComboAttackAnimation` | ✓ |
| `epicfight:biped/combat/sword_dual_dash` | `DashAttackAnimation` | ✓ |
| `wom:biped/skill/dualsword_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/satsujin_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `womplus:biped/execution/nova_dual_execute` | `ExecutionAttackAnimation` | ✓ |

### 궁수

**순수 모션(자체 타격 없음 · 자세/재장전/조준)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/living/hold_crossbow` | `StaticAnimation` | ✓ |
| `epicfight:biped/combat/crossbow_reload` | `StaticAnimation` | ✓ |
| `wom:biped/skill/antitheus_aiming` | `AimAnimation` | ✓ |
| `wom:biped/skill/enderblaster_onehand_aiming` | `AimAnimation` | ✓ |
| `wom:biped/skill/enderblaster_onehand_reload` | `StaticAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_aiming` | `AimAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_reload` | `StaticAnimation` | ✓ |

**발사 모션(AttackAnimation 계열 · 멀티파트 포함)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/combat/bow_aim` | `AimAnimation` | 멀티파트(파일 없음) |
| `epicfight:biped/combat/bow_shot` | `ReboundAnimation` | 멀티파트(파일 없음) |
| `epicfight:biped/combat/crossbow_aim` | `AimAnimation` | 멀티파트(파일 없음) |
| `epicfight:biped/combat/crossbow_shot` | `ReboundAnimation` | 멀티파트(파일 없음) |
| `wom:biped/skill/antitheus_shoot` | `AntitheusShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_onehand_shoot_1` | `EnderblasterShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_onehand_shoot_2` | `EnderblasterShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_onehand_shoot_3` | `EnderBlasterLazerAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_shoot_1` | `EnderblasterShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_shoot_2` | `EnderblasterShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_shoot_3` | `EnderblasterShootAttackAnimation` | ✓ |
| `wom:biped/skill/enderblaster_twohand_shoot_4` | `EnderBlasterLazerAnimation` | ✓ |
| `wom:biped/skill/napoleon_shoot_1` | `SpecialAttackAnimation` | ✓ |
| `wom:biped/skill/napoleon_shoot_2` | `SpecialAttackAnimation` | ✓ |
| `wom:biped/skill/napoleon_shoot_3` | `SpecialAttackAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_shoot_l1_owner` | `AttackAnimation` | ✓ |

### 법사

**순수 모션(자체 타격 없음)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `wom:biped/skill/staff_buster_windup` | `StaticAnimation` | ✓ |
| `wom:biped/living/staff_idle` | `StaticAnimation` | ✓ |
| `wom:biped/living/staff_run` | `MovementAnimation` | ✓ |
| `wom:biped/skill/meditation_siting` | `StaticAnimation` | ✓ |
| `wom:biped/skill/meditation_breathing` | `StaticAnimation` | ✓ |
| `wom:biped/skill/orbit_light_beam` | `ActionAnimation` | ✓ |
| `womplus:biped/skill/astral_acceleration` | `ActionAnimation` | ✓ |
| `womplus:biped/skill/blackstar_dfb_windup` | `StaticAnimation` | ✓ |
| `womplus:biped/skill/nova_onehand_dfb_windup` | `StaticAnimation` | ✓ |

**공격 모션(AttackAnimation 계열)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `wom:biped/combat/staff_auto_1` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/combat/staff_auto_2` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/combat/staff_auto_3` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/combat/staff_dash` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/combat/staff_squall` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/combat/staff_kingkong` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/staff_buster_release` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/staff_charybdisandscylla` | `BasicMultipleAttackAnimation` | ✓ |
| `wom:biped/skill/moonless_lunar_echo` | `SpecialAttackAnimation` | ✓ |
| `wom:biped/skill/moonless_lunar_eclipse` | `SpecialAttackAnimation` | ✓ |
| `wom:biped/skill/moonless_lunar_fullmoon` | `SpecialAttackAnimation` | ✓ |

### 회피/구르기/스텝

**순수 모션(DodgeAnimation · ActionAnimation 계열)**

| 애니메이션 ID | 클래스 | JSON |
|---|---|---|
| `epicfight:biped/skill/roll_forward` | `DodgeAnimation` | ✓ |
| `epicfight:biped/skill/roll_backward` | `DodgeAnimation` | ✓ |
| `epicfight:biped/skill/step_forward` | `DodgeAnimation` | ✓ |
| `epicfight:biped/skill/step_backward` | `DodgeAnimation` | ✓ |
| `epicfight:biped/skill/step_left` | `DodgeAnimation` | ✓ |
| `epicfight:biped/skill/step_right` | `DodgeAnimation` | ✓ |
| `wom:biped/skill/roll_forward` | `DodgeAnimation` | ✓ |
| `wom:biped/skill/roll_backward` | `DodgeAnimation` | ✓ |
| `wom:biped/skill/roll_left` | `DodgeAnimation` | ✓ |
| `wom:biped/skill/roll_right` | `DodgeAnimation` | ✓ |
| `wom:biped/skill/dodgemaster_back` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/dodgemaster_left` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/dodgemaster_right` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/time_travel` | `CancelableDodgeAnimation` | ✓ |
| `wom:biped/skill/biped_sprint` | `MovementAnimation` | ✓ |
| `wom:biped/skill/biped_sprint_slide` | `ActionAnimation` | ✓ |
| `wom:biped/skill/biped_sprint_jump` | `ActionAnimation` | ✓ |
| `wom:biped/skill/biped_sprint_left_step` | `StaticAnimation` | ✓ |
| `wom:biped/skill/biped_sprint_right_step` | `StaticAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_dodge_f_owner` | `DodgeAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_dodge_b_owner` | `DodgeAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_dodge_l_owner` | `DodgeAnimation` | ✓ |
| `sword_soaring:biped/vatansever/skill/vatansever_dodge_r_owner` | `DodgeAnimation` | ✓ |

### 직업별 한계 요약

- **전사**: 가장 풍부. 한손검·양손검·창·도끼·타치·특대검(WoM/womplus)까지 콤보·대시·에어슬래시·가드·차지 모션이 4개 jar에 걸쳐 다수.
- **도적**: 단검/쌍단검 콤보·대시(`dagger_auto*` · `dagger_dual_auto*` · `sword_dual_*`)와 WoM 그림자 스텝/엔더 스텝, 쌍검 버스터. 순수 모션은 가드·차지·스텝 계열이 주로 쓰인다.
- **궁수 — 한계 큼**: **활 전용 단독 모션(시위 당기기·발사)이 사실상 없다.**
  - Epic Fight의 `bow_aim`/`bow_shot`/`crossbow_aim`/`crossbow_shot`은 멀티파트 메타 애니메이션(단독 JSON 없음)이고, 순수 모션은 `hold_crossbow`(석궁 자세) · `crossbow_reload`(재장전)뿐이다.
  - 대안은 WoM의 총기류 모션: `enderblaster_onehand/twohand_*`(조준·사격·재장전·에바드), `antitheus_aiming/shoot`, `napoleon_shoot_1~3/reload_1~3`. 이들은 AimAnimation/StaticAnimation(순수) + shoot 계열(AttackAnimation 계열) 조합.
  - 활 스킬에 쓰려면 `wom:biped/skill/enderblaster_onehand_aiming`(조준 자세) + `..._reload`(시위 당김 대체) 같은 순수 모션 조합이 현실적이다.
- **법사 — 지팡이 전용 '마법 시전' 모션은 적다**: WoM `staff_*`(지팡이 평타·대시·스쿼럴·킹콩·카리브디스/스킬라·버스터 모으기/방출)와 `staff_idle/run`이 있으나 대부분 WoM 지팡이 무기 전용 공격 모션이다.
  순수 모션은 `staff_buster_windup`(모으기) · `staff_idle` · `staff_run` · `meditation_siting` · `meditation_breathing` · `orbit_light_beam` · `womplus`의 `astral_acceleration` · `blackstar_dfb_windup` · `nova_onehand_dfb_windup` 정도이고,
  별도의 원소 마법(화염/빙결/번개) 시전 전용 biped 모션은 4개 jar에 없다. `moonless_lunar_*` · `staff_charybdisandscylla` · `staff_buster_release` 등 스킬 모션은 모두 AttackAnimation 계열(자체 타격 주의)이다.
- **회피/구르기/스텝**: Epic Fight 기본 6종(앞뒤 구르기 + 4방향 스텝), WoM 4방향 구르기 · 그림자 스텝 · 엔더 스텝 · 닷지마스터 · 타임 트래블 · 스프린트(슬라이드/점프/좌우 스텝), Sword Soaring 바탄세버 4방향 `*_dodge_*_owner`(DodgeAnimation)까지 충분하다.

## 5. 빌드 · 검증

- **빌드**: `python3 mods-src/raks_mobs/build.py` (기존 스크립트 그대로 · JDK 21 javac + jar)
  - 결과: `raks_mobs-1.0.0.jar` **6,427,781 B** (직전 6,424,932 B) · class 86 · resource 352
  - 직전 jar의 437개 항목과 SHA-256 1:1 대조 → **변경 0 · 누락 0**, 추가 1개(`EpicFightAnimBridge.class`)
- **바이트코드/시그니처 검증** (`/workspace/epic_bridge_work/verify_bridge.py` — 28/28 PASS)
  - 브리지 공개 시그니처 3종 · 리플렉션 대상 클래스 4개/메서드 이름 7개 리터럴 · `Class.forName` 4회 · `ModList.isLoaded` 가드
  - 실제 `epic-fight-21.18.0` jar에서 `EpicFightCapabilities.getServerPlayerPatch(ServerPlayer)` · `AnimationManager.byKey(String)` · `AssetAccessor.get()/inRegistry()` · `PlayerPatch.isEpicFightMode()` · `LivingEntityPatch.playAnimationSynchronized(AssetAccessor, float)` · `getAnimator()` **전부 일치**
  - 상속 체인 `ServerPlayerPatch → PlayerPatch → LivingEntityPatch` 확인 · 컴파일 타임 EF 타입 참조 0
- **단위 하네스** (`/workspace/epic_bridge_work/harness` — 테스트 전용 스텁으로 격리, jar 미포함)
  - `ef` 모드 **40/40 PASS** · `noef`(Epic Fight 미로드) **5/5 PASS** · `nullml`(ModList 없음) **5/5 PASS**
  - 생활 월드(overworld · the_nether · the_end) → `false` + `playAnimationSynchronized` 호출 **0회** (차원 검사가 최우선 no-op)
  - `kubejs:rrpg` · `kubejs:rrpg_boss` + EPICFIGHT + 정상 → `true`, accessor 와 `convertTimeModifier`(0.25 · -1.0) 그대로 전달
  - VANILLA 모드 · patch null · animator null · 미등록 ID · `inRegistry=false` · `get()==null` · 사망/비생존/관전 · null/공백/초과 ID · NaN/Infinity · 내부 예외 → 전부 안전하게 `false`, 재생 호출 0회
- **`audit_qa/run_all.py`** — 9/9 ALL PASS (별도 확인, 아래 보고 참조)
- **미검증**: 인게임 실기(실제 서버·클라에서 다른 플레이어 화면 동기화, AttackAnimation 자체 타격 여부, 각 모션의 상태 잠금 체감)는 아직 확인하지 않았다.

## 6. 적용·재시작

- 서버: `pack/mods/raks_mobs-1.0.0.jar` 교체 → **서버 재시작 필요**(모드 jar 재적재).
- 클라: 이번 변경은 서버 전용 API(패킷은 Epic Fight 기존 `SPAnimatorControl` 재사용). 클라에도 같은 `raks_mobs-1.0.0.jar`를 배포해야 클라 쪽 `raks_mobs` 클래스 목록이 일치한다 → **클라 재시작(재접속) 필요**. 별도 새 패킷/새 믹신/새 설정 없음.
- KubeJS 스킬 스크립트는 이번 작업에서 한 줄도 바꾸지 않았다. 다음 단계에서 안(A/B/C)을 고르면 각 스킬 시전 훅에 `playSkillAnimation(...)` 한 줄을 붙이는 식으로 매핑한다.


## 7. 2027-01-02 회피기(구르기·스텝) 전용 — `playDodgeAnimation` + `raks_mobs:dodge_motion` → **§8 에서 삭제(EF 정식 DodgeSkill 전환)**

| 메서드 | 반환 | 설명 |
|---|---|---|
| ~~`playDodgeAnimation(...)`~~ | — | **2027-01-02 1.5.83 피드백으로 삭제.** `EpicFightAnimBridge.java` 자체가 jar 에서 빠졌다(KubeJS 에서 회피를 EF 정식 `DodgeSkill` 로 돌리며 사용처가 없어짐). |
| `EpicFightDodgeMotion.broadcastScale(ServerPlayer, double, int)` | `boolean` | 서버 `RpgSkill_Server_v1.js onEfDodgeCast` 가 호출 — `raks_mobs:dodge_motion` 을 추적자+본인에게 보낸다. |
| `raks_mobs:dodge_motion` | S2C | `DodgeMotionPayload {entityId, scale, durationMs}` → 클라 `EpicFightDodgeMotion.applyOnClient` → `EpicFightAttackNoMove.applyDodgeScale` 가 `DodgeAnimation` 의 getCoordVector 수평(x, z)에만 곱한다(y 보존 · EF 원본 y=0). |

- **왜 본인에게도 애니메이션이 가는가**: 1.5.82/1.5.83 문서의 "`playAnimationSynchronized` 브로드캐스트는 본인을 제외한다" 서술은 **틀렸다** — `ServerPlayerPatch.sendToAllPlayersTrackingMe` 가 `sendToAllPlayerTrackingThisEntityWithSelf`(= `PacketDistributor.sendToPlayersTrackingEntityAndSelf`)로 오버라이드되어 있어 EF 정식 `DodgeSkill` 은 **본인 포함 추적자 전원**에게 `SPAnimatorControl` 을 보낸다(EF 21.18.0 `ServerPlayerPatch` 소스 확인). 1.5.82/1.5.83 에서 본인 화면에 모션이 없었던 것은 `playDodgeAnimation` 이 `false` 를 돌려주어 **폴백 tp·파티클만 실행**됐기 때문이다.
- **변경 이력 요약**: 1.5.83 의 자작 재생(`playDodgeAnimation` · `evadeTeleport` · `fxEvade`)은 전부 삭제되고, 구르기·스텝은 EF `epicfight:roll` · `epicfight:step` (`DodgeSkill`)이 그대로 실행한다. KubeJS 는 EF `CAST_SKILL` 이벤트에서 마나·쿨타임·무적 프레임·거리 배율만 얹고, EF DODGE 슬롯(`SkillSlots.DODGE`)에 플레이어 투자에 맞는 스킬을 장착/동기화한다(`syncEvadeEfSkill`).

## 8. 2027-01-02 (1.5.83 피드백) `EpicFightAnimBridge` 삭제 · EF 정식 DodgeSkill 전환

- **삭제**: `mods-src/raks_mobs/src/main/java/com/raks/mobs/bridge/EpicFightAnimBridge.java` (KubeJS 사용처 없음 · `playSkillAnimation` 데드 코드).
- **유지/신설**: `compat/EpicFightDodgeMotion.broadcastScale` (위 표) · `EpicFightAttackNoMoveMixin` 의 `DodgeAnimation` 공허 낙하 가드(목표 지점 아래 1.1칸까지 발판·벽·유체가 없으면 그 틱 수평 루트 모션 0).
- **공격 애니메이션 W 전진 규칙**(`EpicFightAttackNoMove.filterHorizontal`)은 변경 없음 — W 누르고 공격할 때만 전진, 아니면 제자리.
- **검증**: `python3 /workspace/rollres_native_qa/server_qa.py` 155/155 · `audit_qa/run_all.py` 9/9 · `mixin_audit_work/audit.py` EpicFightAttackNoMoveMixin OK · `mods-src/raks_mobs/build.py` 통과(`6,482,579 B` · class 114).
