package com.raks.mobs.compat;

import java.lang.reflect.Method;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ⚔️ Epic Fight 21.18.0 「공격 애니메이션 자동 전진(루트 모션) 제거」 판정 로직 (2026-12-31 · main only)
 *
 *   형락님: "그리고 epic Fight 모드때문에 때릴때 앞으로 걸어나가는거 안걸어나가지게해줘"
 *
 *   Epic Fight 의 모든 ActionAnimation 계열은 매 틱 {@code ActionAnimation.tick} → {@code move(patch, accessor)}
 *   → {@code getCoordVector(patch, accessor)} 가 뽑은 좌표 벡터만큼 {@code LivingEntity.move(MoverType.SELF, vec)}
 *   를 직접 호출해 플레이어를 앞으로 밀어 준다(자체 이동 · deltaMovement 무관).
 *   그 {@code getCoordVector} 의 반환값에서 **수평(x, z)만 0 으로** 바꾸는 판정을 이 클래스가 맡는다.
 *
 *   ── 제거 대상 ──────────────────────────────────────────────
 *   · 애니메이션이 {@code yesman.epicfight.api.animation.types.AttackAnimation} 또는 그 하위 클래스
 *     (ComboAttackAnimation · DashAttackAnimation · AirSlashAnimation · MountAttackAnimation ·
 *      RangedAttackAnimation · BasicMultipleAttackAnimation · SpecialAttackAnimation · UltimateAttackAnimation ·
 *      DatapackAttackAnimation · WoM/Weapon 스킬 공격 모션 등 — 전부 AttackAnimation 하위)
 *   · 패치가 플레이어({@code yesman.epicfight.world.capabilities.entitypatch.player.PlayerPatch} 하위 —
 *     ServerPlayerPatch · AbstractClientPlayerPatch · LocalPlayerPatch)
 *   · 원본 엔티티가 모험 월드({@code kubejs:rrpg} · {@code kubejs:rrpg_boss}) 에 있을 때
 *   → 반환 좌표를 (0, y, 0) 으로. **y(수직)는 그대로 보존**한다.
 *
 *   ── 보존 대상 ──────────────────────────────────────────────
 *   · DodgeAnimation(구르기 roll_forward/backward · 스텝 step_forward/backward/left/right) — AttackAnimation 이 아니다 → 통과.
 *   · ActionAnimation 중 공격이 아닌 것(낙하·기타 연출) → 통과.
 *   · 몹/보스(HumanoidMobPatch 등 플레이어 패치가 아님) → 통과.
 *   · 생활 월드(overworld · nether · end 등 그 외 모든 차원) → 통과.
 *
 *   ── 안전성 ─────────────────────────────────────────────────
 *   · Epic Fight · Minecraft 타입을 컴파일 타임에 직접 참조하지 않는다(전부 클래스 이름 + 리플렉션).
 *     Epic Fight 미설치 · 클래스 변경 · 어떤 예외든 절대 던지지 않고 null(변경 없음)을 돌려준다.
 *   · 애니메이션/패치 클래스 판별은 상속 체인 이름 비교(ClassValue 캐시) — 호출마다 비용 없음.
 */
public final class EpicFightAttackNoMove {
    private EpicFightAttackNoMove() {}

    private static final String CLS_ATTACK_ANIMATION = "yesman.epicfight.api.animation.types.AttackAnimation";
    private static final String CLS_PLAYER_PATCH = "yesman.epicfight.world.capabilities.entitypatch.player.PlayerPatch";
    private static final String DIM_RRPG = "kubejs:rrpg";
    private static final String DIM_RRPG_BOSS = "kubejs:rrpg_boss";

    /** 애니메이션 클래스가 AttackAnimation(또는 하위)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_ATTACK_ANIMATION = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_ATTACK_ANIMATION);
        }
    };

    /** 패치 클래스가 PlayerPatch(또는 하위: ServerPlayerPatch · LocalPlayerPatch …)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_PLAYER_PATCH = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_PLAYER_PATCH);
        }
    };

    // 리플렉션 메서드 캐시 (클래스별 1회 조회)
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_GET_ORIGINAL = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_LEVEL = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_DIMENSION = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_LOCATION = new ConcurrentHashMap<>();

    /**
     * 공격 애니메이션 루트 모션의 수평 성분을 0으로 막아야 하는지 판정한다.
     *
     * @param animation 이 애니메이션 인스턴스({@code ActionAnimation} = mixin 의 this)
     * @param patch     {@code LivingEntityPatch} 인스턴스
     * @param x         원래 루트 모션 x
     * @param y         원래 루트 모션 y
     * @param z         원래 루트 모션 z
     * @return  막아야 하면 {@code {0.0, y, 0.0}} · 그대로 두면 {@code null}
     */
    public static double[] filterHorizontal(Object animation, Object patch, double x, double y, double z) {
        try {
            if (animation == null || patch == null) return null;
            if (!IS_ATTACK_ANIMATION.get(animation.getClass()).booleanValue()) return null;
            if (!IS_PLAYER_PATCH.get(patch.getClass()).booleanValue()) return null;
            if (!isAdventurePlayer(patch)) return null;
            if (x == 0.0D && z == 0.0D) return null; // 이미 수평 이동 없음 → 변경 없음
            return new double[]{0.0D, y, 0.0D};
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 패치의 원본 엔티티가 모험 월드(kubejs:rrpg · kubejs:rrpg_boss)에 있는지 — 읽지 못하면 false(생활 월드 취급). */
    private static boolean isAdventurePlayer(Object patch) {
        try {
            Object entity = invoke(patch, M_GET_ORIGINAL, "getOriginal");
            if (entity == null) return false;
            Object level = invoke(entity, M_LEVEL, "level");
            if (level == null) return false;
            Object dimKey = invoke(level, M_DIMENSION, "dimension");
            if (dimKey == null) return false;
            Object loc = invoke(dimKey, M_LOCATION, "location");
            if (loc == null) return false;
            String dim = loc.toString();
            return DIM_RRPG.equals(dim) || DIM_RRPG_BOSS.equals(dim);
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static Object invoke(Object target, ConcurrentHashMap<Class<?>, Optional<Method>> cache, String name) throws Exception {
        Class<?> cls = target.getClass();
        Optional<Method> opt = cache.get(cls);
        if (opt == null) {
            opt = Optional.ofNullable(findPublicMethod(cls, name));
            cache.putIfAbsent(cls, opt);
        }
        if (opt.isEmpty()) return null;
        return opt.get().invoke(target);
    }

    private static Method findPublicMethod(Class<?> cls, String name) {
        try {
            Method m = cls.getMethod(name);
            try { m.setAccessible(true); } catch (Throwable ignored) {}
            return m;
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** 클래스 상속 체인(자기 자신 포함)에 FQN 이 그대로 있는지 — 로딩 없이 이름만 비교. */
    static boolean hierarchyContains(Class<?> type, String fqn) {
        for (Class<?> c = type; c != null; c = c.getSuperclass()) {
            if (fqn.equals(c.getName())) return true;
        }
        return false;
    }
}
