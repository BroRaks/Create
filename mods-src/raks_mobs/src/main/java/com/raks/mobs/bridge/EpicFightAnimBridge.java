package com.raks.mobs.bridge;

import com.mojang.logging.LogUtils;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.fml.ModList;
import org.slf4j.Logger;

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
