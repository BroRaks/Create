package com.raks.mobs.bridge;

import com.mojang.logging.LogUtils;
import com.raks.mobs.network.DodgeMotionPayload;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.fml.ModList;
import net.neoforged.neoforge.network.PacketDistributor;
import org.slf4j.Logger;

import java.lang.reflect.Constructor;
import java.lang.reflect.Method;

/**
 * ⚔️ Epic Fight 21.18.0 「범용 스킬 모션 재생 브리지」 (2026-12-31 · main only)
 *
 *   KubeJS 서버 스크립트가 {@code Java.loadClass('com.raks.mobs.bridge.EpicFightAnimBridge')} 로 바로 호출한다.
 *   전 직업 스킬이 Epic Fight 의 인간형(biped) 애니메이션을 「모션」 으로만 재생할 수 있게 해 주는 얇은 정적 브리지다.
 *   스킬 구성(A/B/C 안) · 데미지 · 쿨타임 · 자원 소모는 이 클래스가 전혀 건드리지 않는다 — 호출하는 쪽(KubeJS)이 한다.
 *
 * ── 제공 메서드 ───────────────────────────────────────────────
 *   · isAvailable() : Epic Fight 가 로드되어 있고 리플렉션 API 가 모두 해석됐는지.
 *   · hasAnimation(String animId) : AnimationManager 에 「등록된」 애니메이션 ID 인지 (예: "epicfight:biped/combat/dagger_auto1").
 *   · playSkillAnimation(ServerPlayer player, String animId, float convertTimeModifier) :
 *       모험 월드(kubejs:rrpg · kubejs:rrpg_boss) 한정 · 생존 · 비관전 · Epic Fight 전투 모드(EPICFIGHT) 일 때만
 *       ServerPlayerPatch.playAnimationSynchronized(accessor, convertTimeModifier) 로 재생 + 추적 중인 다른 플레이어에게 동기화.
 *       성공 true / 그 외(생활 월드 포함) false.  생활 월드는 다른 검사 전에 즉시 no-op + false.
 *
 * ── Epic Fight 21.18.0 실제 바이트코드(javap)로 확인한 리플렉션 대상 ──────────────
 *   · yesman.epicfight.world.capabilities.EpicFightCapabilities
 *       public static ServerPlayerPatch getServerPlayerPatch(ServerPlayer)
 *   · yesman.epicfight.world.capabilities.entitypatch.player.ServerPlayerPatch extends PlayerPatch extends LivingEntityPatch
 *       public boolean isEpicFightMode()                        // PlayerPatch#playerMode == EPICFIGHT
 *       public Animator getAnimator()                           // LivingEntityPatch (제네릭 소거 반환 Animator)
 *       public void playAnimationSynchronized(AssetAccessor, float) // LivingEntityPatch — animator.playAnimation + SPAnimatorControl 브로드캐스트
 *   · yesman.epicfight.api.animation.AnimationManager
 *       public static AnimationAccessor byKey(String)            // 없으면 null (예외 아님)
 *   · yesman.epicfight.api.asset.AssetAccessor
 *       public Object get() / public boolean inRegistry()
 *
 * ── 안전성 ─────────────────────────────────────────────────────
 *   · Epic Fight 클래스를 컴파일 타임에 직접 참조하지 않는다(전부 리플렉션 + ModList.get().isLoaded("epicfight") 가드).
 *     미설치 · 클래스 로딩 실패 · 어떤 예외든 절대 밖으로 던지지 않고 false 만 돌려준다.
 *   · 주의: Epic Fight 의 AttackAnimation 계열(BasicMultipleAttackAnimation 포함)은 클라 틱에서 자체 타격 판정
 *     (hurtCollidingEntities → patch.attack)을 돌릴 수 있다. 스킬 데미지를 KubeJS 가 따로 준다면 순수 모션
 *     애니메이션(StaticAnimation · ActionAnimation · DodgeAnimation · GuardAnimation)을 고르는 편이 안전하다.
 *     자세한 API · 카탈로그는 docs/epicfight-skill-anim-bridge.md 참조.
 */
public final class EpicFightAnimBridge {
    private EpicFightAnimBridge() {}

    private static final Logger LOGGER = LogUtils.getLogger();
    private static final Object LOCK = new Object();

    private static final String EF_MOD_ID = "epicfight";
    private static final String DIM_RRPG = "kubejs:rrpg";
    private static final String DIM_RRPG_BOSS = "kubejs:rrpg_boss";

    private static final String CLS_CAPABILITIES = "yesman.epicfight.world.capabilities.EpicFightCapabilities";
    private static final String CLS_SERVER_PLAYER_PATCH = "yesman.epicfight.world.capabilities.entitypatch.player.ServerPlayerPatch";
    private static final String CLS_ANIMATION_MANAGER = "yesman.epicfight.api.animation.AnimationManager";
    private static final String CLS_ASSET_ACCESSOR = "yesman.epicfight.api.asset.AssetAccessor";

    private static volatile boolean resolved;
    private static volatile boolean available;

    private static Class<?> assetAccessorClass;
    private static Method mGetServerPlayerPatch; // EpicFightCapabilities.getServerPlayerPatch(ServerPlayer)
    private static Method mByKey;                // AnimationManager.byKey(String)
    private static Method mInRegistry;           // AssetAccessor.inRegistry()
    private static Method mAccessorGet;          // AssetAccessor.get()
    private static Method mIsEpicFightMode;      // PlayerPatch.isEpicFightMode()
    private static Method mGetAnimator;          // LivingEntityPatch.getAnimator()
    private static Method mPlayAnimSync;         // LivingEntityPatch.playAnimationSynchronized(AssetAccessor, float)

    // ── 회피기(구르기·스텝) 전용 — 2027-01-02 ──────────────────────────────────────────
    //    · PlayerPatch.setModelYRot(float, boolean)  (ServerPlayerPatch 오버라이드가 SPModifyPlayerData.setPlayerYRot 를 추적자+본인에게 전송)
    //    · SPAnimatorControl(AbstractAnimatorControl$Action, AssetAccessor, LivingEntityPatch, float) ← 본인에게 PLAY 패킷을 직접 보내기 위한 생성자
    //    (EF 의 playAnimationSynchronized 는 ChunkMap$TrackedEntity.seenBy 로만 보내 「본인」이 빠진다 → 본인 클라에 애니메이션이 재생되지 않는다)
    private static volatile boolean dodgeResolved;
    private static volatile boolean dodgeAvailable;
    private static Method mSetModelYRot;             // PlayerPatch.setModelYRot(float, boolean)
    private static Constructor<?> cAnimatorControl;  // SPAnimatorControl(Action, AssetAccessor, LivingEntityPatch, float)
    private static Object actionPlay;                // AbstractAnimatorControl$Action.PLAY

    private static void resolve() {
        if (resolved) return;
        synchronized (LOCK) {
            if (resolved) return;
            boolean ok = false;
            try {
                if (ModList.get() != null && ModList.get().isLoaded(EF_MOD_ID)) {
                    Class<?> caps = Class.forName(CLS_CAPABILITIES);
                    Class<?> patch = Class.forName(CLS_SERVER_PLAYER_PATCH);
                    Class<?> mgr = Class.forName(CLS_ANIMATION_MANAGER);
                    Class<?> accessor = Class.forName(CLS_ASSET_ACCESSOR);

                    Method getPatch = caps.getMethod("getServerPlayerPatch", ServerPlayer.class);
                    Method byKey = mgr.getMethod("byKey", String.class);
                    Method inRegistry = accessor.getMethod("inRegistry");
                    Method get = accessor.getMethod("get");
                    Method isEpic = patch.getMethod("isEpicFightMode");
                    Method getAnimator = patch.getMethod("getAnimator");
                    Method playSync = patch.getMethod("playAnimationSynchronized", accessor, float.class);

                    assetAccessorClass = accessor;
                    mGetServerPlayerPatch = getPatch;
                    mByKey = byKey;
                    mInRegistry = inRegistry;
                    mAccessorGet = get;
                    mIsEpicFightMode = isEpic;
                    mGetAnimator = getAnimator;
                    mPlayAnimSync = playSync;
                    ok = true;
                }
            } catch (Throwable t) {
                ok = false;
                LOGGER.warn("[EpicFightAnimBridge] Epic Fight 모션 브리지를 사용할 수 없습니다 — 호출은 모두 false 로 처리됩니다: {}", t.toString());
            }
            available = ok;
            resolved = true;
        }
    }

    /** 회피기 브리지 전용 리플렉션 대상 해석 — 기본 브리지(available)와 분리해 한쪽 실패가 다른 스킬 모션을 막지 않는다. */
    private static void resolveDodge() {
        if (dodgeResolved) return;
        synchronized (LOCK) {
            if (dodgeResolved) return;
            boolean ok = false;
            try {
                resolve();
                if (available) {
                    Class<?> playerPatch = Class.forName("yesman.epicfight.world.capabilities.entitypatch.player.PlayerPatch");
                    Class<?> animatorControl = Class.forName("yesman.epicfight.network.server.SPAnimatorControl");
                    Class<?> action = Class.forName("yesman.epicfight.network.common.AbstractAnimatorControl$Action");
                    Class<?> livingPatch = Class.forName("yesman.epicfight.world.capabilities.entitypatch.LivingEntityPatch");

                    Method setModelYRot = playerPatch.getMethod("setModelYRot", float.class, boolean.class);
                    Constructor<?> ctor = animatorControl.getConstructor(action, assetAccessorClass, livingPatch, float.class);
                    Object play = null;
                    Object[] constants = action.getEnumConstants();
                    if (constants != null) {
                        for (Object c : constants) {
                            if (c != null && "PLAY".equals(c.toString())) { play = c; break; }
                        }
                    }
                    if (play != null) {
                        mSetModelYRot = setModelYRot;
                        cAnimatorControl = ctor;
                        actionPlay = play;
                        ok = true;
                    }
                }
            } catch (Throwable t) {
                ok = false;
                LOGGER.warn("[EpicFightAnimBridge] Epic Fight 회피기 브리지를 사용할 수 없습니다 — 구르기·스텝은 기존 이동으로 대체됩니다: {}", t.toString());
            }
            dodgeAvailable = ok;
            dodgeResolved = true;
        }
    }

    /** Epic Fight 모드가 로드되어 있고 브리지 API 가 모두 해석됐는지. */
    public static boolean isAvailable() {
        resolve();
        return available;
    }

    /**
     * Epic Fight 애니메이션 레지스트리에 실제로 「등록된」 ID 인지 확인한다.
     * 예: "epicfight:biped/combat/sword_auto1", "wom:biped/skill/staff_buster_release", "womplus:biped/skill/astral_acceleration".
     * 등록돼 있지 않거나, null · 공백 · 형식 오류 · 미설치면 false.
     */
    public static boolean hasAnimation(String animId) {
        if (animId == null) return false;
        String id = animId.trim();
        if (id.isEmpty() || id.length() > 256) return false;
        resolve();
        if (!available) return false;
        try {
            Object acc = mByKey.invoke(null, id);
            if (acc == null) return false;
            Object inReg = mInRegistry.invoke(acc);
            return Boolean.TRUE.equals(inReg);
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 모험 월드(kubejs:rrpg · kubejs:rrpg_boss)에서만 Epic Fight 스킬 모션을 동기화 재생한다.
     *
     *   1) 생활 월드(그 외 모든 차원) → 즉시 no-op + false (Epic Fight API 를 아예 호출하지 않는다).
     *   2) player == null · 비생존(사망) · 관전 → false.
     *   3) Epic Fight 미설치 · ServerPlayerPatch 없음 · 전투 모드(EPICFIGHT) 아님 → false.
     *   4) animId 미등록 · 로드 실패 · convertTimeModifier 가 NaN/무한대 → false.
     *   5) ServerPlayerPatch.playAnimationSynchronized(accessor, convertTimeModifier) 호출 성공 → true.
     *
     * @param player               서버 플레이어 (KubeJS의 event.player / ServerEvents 훅의 player)
     * @param animId               "namespace:path" 형식의 Epic Fight 애니메이션 ID
     * @param convertTimeModifier  전환(링크) 시간 보정 배수 — Epic Fight playAnimationSynchronized 의 두 번째 인자 그대로
     */
    public static boolean playSkillAnimation(ServerPlayer player, String animId, float convertTimeModifier) {
        if (player == null || animId == null) return false;
        if (!isSkillWorld(player)) return false; // 생활 월드 100% no-op
        if (Float.isNaN(convertTimeModifier) || Float.isInfinite(convertTimeModifier)) return false;
        String id = animId.trim();
        if (id.isEmpty() || id.length() > 256) return false;
        resolve();
        if (!available) return false;
        try {
            if (!player.isAlive() || player.isSpectator() || player.isDeadOrDying()) return false;

            Object patch = mGetServerPlayerPatch.invoke(null, player);
            if (patch == null) return false;
            if (!Boolean.TRUE.equals(mIsEpicFightMode.invoke(patch))) return false;
            if (mGetAnimator.invoke(patch) == null) return false;

            Object acc = mByKey.invoke(null, id);
            if (acc == null) return false;
            if (!Boolean.TRUE.equals(mInRegistry.invoke(acc))) return false;
            Object anim = mAccessorGet.invoke(acc);
            if (anim == null) return false;

            mPlayAnimSync.invoke(patch, acc, convertTimeModifier);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * Epic Fight 모드 자체 회피기(DodgeSkill: roll · step)처럼 구르기·스텝을 재생한다 — 2027-01-02 (형락님 "Epic Fight 모드 회피기 처럼 굴러야함").
     *
     *   Epic Fight 21.18.0 DodgeSkill.executeOnServer 와 같은 순서를 서버에서 재현한다:
     *     1) 루트 모션 배율(scale) 을 추적 중인 모든 플레이어 + 본인에게 raks_mobs:dodge_motion 으로 보낸다.
     *     2) patch.playAnimationSynchronized(accessor, 0f) — 서버 애니메이터 재생 + 다른 플레이어에게 SPAnimatorControl(PLAY) 브로드캐스트.
     *        ★ 이 브로드캐스트는 자기 자신을 제외한다(ChunkMap$TrackedEntity.seenBy · updatePlayer 가 player==entity 를 건너뜀). 그래서
     *     3) 같은 SPAnimatorControl(PLAY) 을 소환자 본인에게 PacketDistributor.sendToPlayer 로 한 번 더 보낸다.
     *     4) patch.setModelYRot(modelYRotDeg, true) — ServerPlayerPatch 오버라이드가 SPModifyPlayerData.setPlayerYRot 를
     *        추적자 + 본인에게 브로드캐스트한다. (좌우 이동은 EF 처럼 전/후 애니메이션 + 모델 yaw ±90° 회전으로 처리)
     *        → 본인 클라 LocalPlayerPatch 가 애니메이션을 재생하고, DodgeAnimation 루트 모션이 클라 틱마다
     *          LivingEntity.move 로 부드럽게 이동시킨다(서버 tp 없음). 타 클라도 시각 동일하게 재생·이동한다.
     *
     *   호출 전 KubeJS 가 쿨타임·마나·무적·안전 경로(거리) 계산을 끝낸 뒤 부르며, scale = 목표거리 ÷ EF 원본거리다.
     *   모험 월드(kubejs:rrpg · kubejs:rrpg_boss) 밖 · 비생존 · 관전 · Epic Fight 전투 모드 아님 · 미등록 애니메이션 → false (호출자는 기존 tp 폴백).
     */
    public static boolean playDodgeAnimation(ServerPlayer player, String animId, double modelYRotDeg, double scale) {
        if (player == null || animId == null) return false;
        if (!isSkillWorld(player)) return false; // 생활 월드 100% no-op
        if (Double.isNaN(modelYRotDeg) || Double.isInfinite(modelYRotDeg)) return false;
        String id = animId.trim();
        if (id.isEmpty() || id.length() > 256) return false;
        double sc = scale;
        if (Double.isNaN(sc) || Double.isInfinite(sc) || sc <= 0.05D) sc = 1.0D;
        if (sc > 3.0D) sc = 3.0D;
        resolve();
        resolveDodge();
        if (!available || !dodgeAvailable) return false;
        try {
            if (!player.isAlive() || player.isSpectator() || player.isDeadOrDying()) return false;

            Object patch = mGetServerPlayerPatch.invoke(null, player);
            if (patch == null) return false;
            if (!Boolean.TRUE.equals(mIsEpicFightMode.invoke(patch))) return false;
            if (mGetAnimator.invoke(patch) == null) return false;

            Object acc = mByKey.invoke(null, id);
            if (acc == null) return false;
            if (!Boolean.TRUE.equals(mInRegistry.invoke(acc))) return false;
            if (mAccessorGet.invoke(acc) == null) return false;

            float rot = (float) modelYRotDeg;
            float s = (float) sc;

            // 1) 루트 모션 배율 — 추적자 + 본인
            try {
                PacketDistributor.sendToPlayersTrackingEntityAndSelf(player, new DodgeMotionPayload(player.getId(), s, 2600));
            } catch (Throwable ignored) {
            }

            // 2) 본인에게 보낼 PLAY 패킷을 먼저 만들어 둔다 (실패하면 아직 서버 애니메이션을 시작하지 않았다 → false 로 폴백)
            Object selfPayload = cAnimatorControl.newInstance(actionPlay, acc, patch, 0.0F);

            // 3) 서버 애니메이터 재생 + 다른 플레이어에게 브로드캐스트 (EF DodgeSkill.executeOnServer 와 같은 순서)
            mPlayAnimSync.invoke(patch, acc, 0.0F);

            // 4) 소환자 본인에게 같은 PLAY 패킷 전송 (EF 의 playAnimationSynchronized 는 본인을 제외한다)
            PacketDistributor.sendToPlayer(player, (CustomPacketPayload) selfPayload);

            // 5) 모델 yaw — EF DodgeSkill 과 같이 애니메이션 뒤에 보낸다. ServerPlayerPatch.setModelYRot(rot, true) 가
            //    추적자 + 본인에게 SPModifyPlayerData.setPlayerYRot 를 브로드캐스트(애니메이션 상태가 TURNING_LOCKED 라 유지된다)
            mSetModelYRot.invoke(patch, rot, Boolean.TRUE);
            return true;
        } catch (Throwable t) {
            LOGGER.warn("[EpicFightAnimBridge] playDodgeAnimation 실패 ({}): {}", id, t.toString());
            return false;
        }
    }

    /** 모험 월드(kubejs:rrpg · kubejs:rrpg_boss)인지 — 읽지 못하면false(안전한 생활 월드 취급). */
    private static boolean isSkillWorld(ServerPlayer player) {
        try {
            String dim = player.level().dimension().location().toString();
            return DIM_RRPG.equals(dim) || DIM_RRPG_BOSS.equals(dim);
        } catch (Throwable t) {
            return false;
        }
    }
}
