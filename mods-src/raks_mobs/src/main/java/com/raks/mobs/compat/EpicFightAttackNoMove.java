package com.raks.mobs.compat;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ⚔️ Epic Fight 21.18.0 「공격 애니메이션 루트 모션」 + 「회피기(구르기·스텝) 루트 모션 배율」 판정 로직 (common · 서버/클라 공용).
 *
 *   형락님(2026-12-31): "그리고 epic Fight 모드때문에 때릴때 앞으로 걸어나가는거 안걸어나가지게해줘"
 *   형락님(2027-01-02): "w누르고 공격하면 공격전진 있어야함" · "구르기가 구르는 모션도없고 그냥 순간이동방식임" · "Epic Fight 모드 회피기 처럼 굴러야함"
 *
 *   Epic Fight 의 모든 ActionAnimation 계열은 매 틱 {@code ActionAnimation.tick} → {@code move(patch, accessor)}
 *   → {@code getCoordVector(patch, accessor)} 가 뽑은 좌표 벡터만큼 {@code LivingEntity.move(MoverType.SELF, vec)}
 *   를 직접 호출해 플레이어를 민다(자체 이동 · deltaMovement 무관). 이 클래스가 그 반환 좌표를 두 가지로 다룬다.
 *
 *   ── 1) 공격 애니메이션의 수평 루트 모션 (W 입력에 따라) ──────────────────────────
 *     · 대상: 애니메이션이 {@code AttackAnimation} 또는 하위(Combo · Dash · AirSlash · Ranged · WoM 무기 스킬 등)
 *       · 패치가 플레이어({@code PlayerPatch} 하위) · 원본 엔티티가 모험 월드(kubejs:rrpg · kubejs:rrpg_boss) 일 때만.
 *     · W(전진 키)를 누르고 있으면 → 반환 좌표를 그대로 둔다(원래의 전진 루트 모션 유지 = 전진 공격).
 *     · W 를 누르지 않으면 → 수평(x, z)만 0 으로, y(수직)는 그대로 → 제자리 공격.
 *     · W 입력 판별은 Epic Fight 가 이미 동기화하는 PlayerPatch.dx/dz 를 읽는다(클라 전용 클래스 참조 없음 → DEDICATED_SERVER 안전):
 *         - 로컬 플레이어 패치(LocalPlayerPatch): MixinLocalPlayer 가 매 틱 {@code dz = LocalPlayer.zza} 로 기록 → dz 가 전진.
 *         - 서버 패치(ServerPlayerPatch) · 타 클라이언트의 원격 패치(AbstractClientPlayerPatch):
 *           CPUpdatePlayerInput(생성자 인자 xxa, zza → record forward=xxa, strafe=zza) → 서버·클라 핸들러가
 *           {@code dx ← strafe(=zza)} · {@code dz ← forward(=xxa)} 로 저장 → dx 가 전진(EF 21.18.0 바이트코드 확인).
 *     · 보존: DodgeAnimation(구르기·스텝) 은 AttackAnimation 이 아니며 아래에서 명시적으로도 제외한다.
 *       몹/보스 패치 · 생활 월드 · 공격이 아닌 ActionAnimation(GuardAnimation 등) · 이미 수평 0 인 좌표 → 무변경.
 *
 *   ── 2) 회피기(DodgeAnimation) 루트 모션 배율 ──────────────────────────────────
 *     · 서버 KubeJS 가 성장표 거리(Lv.1~5)에 맞춰 보낸 raks_mobs:dodge_motion 배율(EpicFightDodgeMotion.scaleFor)을
 *       DodgeAnimation 의 getCoordVector 반환 좌표 수평(x, z)에 곱한다. → EF 원본 모션(roll_forward 3.52칸 ·
 *       step_forward 1.342칸 등)의 자세·곡선은 그대로 두고 최종 이동거리만 스킬 성장표에 맞춘다.
 *     · 배율은 추적자 + 본인 클라에만 도착하고 2.6초 뒤 만료 → 없으면 1.0(무변경).
 *
 *   ── 안전성 ─────────────────────────────────────────────────
 *   · Epic Fight · Minecraft 타입을 컴파일 타임에 직접 참조하지 않는다(전부 클래스 이름 + 리플렉션).
 *   · Epic Fight 미설치 · 클래스 변경 · 어떤 예외든 절대 던지지 않고 null(변경 없음)을 돌려준다.
 *   · 애니메이션/패치 클래스 판별은 상속 체인 이름 비교(ClassValue 캐시) — 호출마다 비용 없음.
 */
public final class EpicFightAttackNoMove {
    private EpicFightAttackNoMove() {}

    private static final String CLS_ATTACK_ANIMATION = "yesman.epicfight.api.animation.types.AttackAnimation";
    private static final String CLS_DODGE_ANIMATION = "yesman.epicfight.api.animation.types.DodgeAnimation";
    private static final String CLS_PLAYER_PATCH = "yesman.epicfight.world.capabilities.entitypatch.player.PlayerPatch";
    private static final String CLS_LOCAL_PLAYER_PATCH = "yesman.epicfight.client.world.capabilites.entitypatch.player.LocalPlayerPatch";
    private static final String DIM_RRPG = "kubejs:rrpg";
    private static final String DIM_RRPG_BOSS = "kubejs:rrpg_boss";
    /** W(전진) 입력 판정 임계값 — zza 는 W 를 누르면 약 +1.0, 안 누르면 0 이하. */
    private static final double FORWARD_EPS = 0.05D;

    /** 애니메이션 클래스가 AttackAnimation(또는 하위)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_ATTACK_ANIMATION = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_ATTACK_ANIMATION);
        }
    };

    /** 애니메이션 클래스가 DodgeAnimation(또는 하위)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_DODGE_ANIMATION = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_DODGE_ANIMATION);
        }
    };

    /** 패치 클래스가 PlayerPatch(또는 하위: ServerPlayerPatch · LocalPlayerPatch …)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_PLAYER_PATCH = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_PLAYER_PATCH);
        }
    };

    /** 패치 클래스가 LocalPlayerPatch(로컬 클라이언트 본인)인지 — 클래스당 1회만 계산. */
    private static final ClassValue<Boolean> IS_LOCAL_PLAYER_PATCH = new ClassValue<>() {
        @Override
        protected Boolean computeValue(Class<?> type) {
            return hierarchyContains(type, CLS_LOCAL_PLAYER_PATCH);
        }
    };

    // 리플렉션 메서드/필드 캐시 (클래스별 1회 조회)
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_GET_ORIGINAL = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_GET_ID = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_LEVEL = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_DIMENSION = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Method>> M_LOCATION = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Field>> F_DZ = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<Class<?>, Optional<Field>> F_DX = new ConcurrentHashMap<>();

    /** 애니메이션이 DodgeAnimation(또는 하위)인지 — 믹신의 회피기 공허 낙하 가드가 사용. */
    public static boolean isDodgeAnimation(Object animation) {
        try {
            if (animation == null) return false;
            return IS_DODGE_ANIMATION.get(animation.getClass()).booleanValue();
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * ActionAnimation.getCoordVector RETURN 의 반환 좌표를 최종 조정한다 — 믹신이 호출하는 단일 진입점.
     *
     * @param animation 이 애니메이션 인스턴스(ActionAnimation = mixin 의 this)
     * @param patch     LivingEntityPatch 인스턴스
     * @return 조정된 {@code {x, y, z}} 또는 변경 없음이면 {@code null}
     */
    public static double[] adjustCoord(Object animation, Object patch, double x, double y, double z) {
        try {
            if (animation == null || patch == null) return null;
            if (IS_DODGE_ANIMATION.get(animation.getClass()).booleanValue()) {
                return applyDodgeScale(patch, x, y, z);   // 회피기는 절대 막지 않는다 — 배율만
            }
            return filterHorizontal(animation, patch, x, y, z);
        } catch (Throwable ignored) {
            return null;
        }
    }

    /**
     * 공격 애니메이션 루트 모션의 수평 성분 처리 (2027-01-02 W 입력 규칙 반영).
     *
     * @return 막아야 하면 {@code {0.0, y, 0.0}} · 그대로 두면(공격 아님 · W 누름 · 대상 아님) {@code null}
     */
    public static double[] filterHorizontal(Object animation, Object patch, double x, double y, double z) {
        try {
            if (animation == null || patch == null) return null;
            if (IS_DODGE_ANIMATION.get(animation.getClass()).booleanValue()) return null; // DodgeAnimation 명시 제외
            if (!IS_ATTACK_ANIMATION.get(animation.getClass()).booleanValue()) return null;
            if (!IS_PLAYER_PATCH.get(patch.getClass()).booleanValue()) return null;
            if (!isAdventurePlayer(patch)) return null;
            if (x == 0.0D && z == 0.0D) return null; // 이미 수평 이동 없음 → 변경 없음
            if (forwardInputOf(patch) > FORWARD_EPS) return null; // W(전진 키) 누름 → 원래 전진 루트 모션 유지
            return new double[]{0.0D, y, 0.0D};
        } catch (Throwable ignored) {
            return null;
        }
    }

    /** DodgeAnimation 루트 모션 배율 적용 — 서버 KubeJS 가 보낸 배율(없으면 1.0 → null). */
    private static double[] applyDodgeScale(Object patch, double x, double y, double z) {
        if (!IS_PLAYER_PATCH.get(patch.getClass()).booleanValue()) return null;
        if (!isAdventurePlayer(patch)) return null;
        if (x == 0.0D && z == 0.0D) return null;
        int id = entityIdOf(patch);
        if (id < 0) return null;
        double s = EpicFightDodgeMotion.scaleFor(id);
        if (!(s > 0.0D) || Math.abs(s - 1.0D) < 0.0005D) return null;
        return new double[]{x * s, y, z * s};
    }

    /**
     * 전진 키(W) 입력값(zza) — 패치 종류에 따라 저장 위치가 다르다(EF 21.18.0 바이트코드 확인).
     *   · LocalPlayerPatch  → dz (MixinLocalPlayer: dz = LocalPlayer.zza)
     *   · 그 외(ServerPlayerPatch · 원격 AbstractClientPlayerPatch) → dx (CPUpdatePlayerInput/SPUpdatePlayerInput: dx ← zza)
     * 읽지 못하면 0.0(전진 아님) 취급.
     */
    private static double forwardInputOf(Object patch) {
        boolean local = IS_LOCAL_PLAYER_PATCH.get(patch.getClass()).booleanValue();
        Optional<Field> opt = fieldOf(patch.getClass(), local ? "dz" : "dx", local ? F_DZ : F_DX);
        if (opt.isEmpty()) return 0.0D;
        try {
            return opt.get().getDouble(patch);
        } catch (Throwable ignored) {
            return 0.0D;
        }
    }

    private static Optional<Field> fieldOf(Class<?> cls, String name, ConcurrentHashMap<Class<?>, Optional<Field>> cache) {
        Optional<Field> opt = cache.get(cls);
        if (opt == null) {
            Field f = null;
            try {
                f = cls.getField(name);
                try { f.setAccessible(true); } catch (Throwable ignored) {}
            } catch (Throwable ignored) {
                f = null;
            }
            opt = Optional.ofNullable(f);
            cache.putIfAbsent(cls, opt);
        }
        return opt;
    }

    /** 패치의 원본 엔티티 id — 실패하면 -1. */
    private static int entityIdOf(Object patch) {
        try {
            Object entity = invoke(patch, M_GET_ORIGINAL, "getOriginal");
            if (entity == null) return -1;
            Object id = invoke(entity, M_GET_ID, "getId");
            if (id instanceof Number) return ((Number) id).intValue();
            return -1;
        } catch (Throwable ignored) {
            return -1;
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
