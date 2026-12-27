package com.raks.mobs.compat;

import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.world.entity.Entity;

import java.lang.reflect.Field;

/**
 * Bosses of Mass Destruction 1.3.3 「Void Blossom(공허의 꽃)」 상태를 KubeJS 서버 스크립트가
 * 읽을 수 있게 해 주는 얇은 리플렉션 브리지 (컴파일 의존성 0 · BOMD jar 없으면 -1/0 반환).
 *
 *  · hitboxId(entity)  — VoidBlossomEntity 의 동기화 엔티티 데이터(hitbox, byte) 값을 읽는다.
 *       0 Idle · 1 Spike · 2 Petal · 3 SpikeWave1 · 4 SpikeWave2 · 5 SpikeWave3 · 6 Spore
 *       → KubeJS(RpgBossVoid_Server_v1.js)가 이 값의 변화를 감지해 원본 공격 타이밍에 맞춘
 *         바닥 텔레그래프 · 수직 빔을 그린다.
 *  · isVoidBlossom(entity) — 클래스 이름으로 공허의 꽃 개체인지 판별.
 *  · projectileImpacted(proj) — SporeBallProjectile.impacted (착탄 후 정지) 값을 읽는다.
 *       → 포자탄 착탄 지점에 1.5초 원형 예고 + 빔을 그린다.
 *
 *  수정 금지: BOMD 클래스는 읽기만 한다.
 */
public final class BomdVoidBridge {
    private BomdVoidBridge() {}

    private static final String VB_CLASS = "com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity";
    private static volatile boolean hitboxTried = false;
    private static volatile Field hitboxField = null;
    private static volatile Class<?> vbClass = null;

    private static void initHitbox() {
        if (hitboxTried) return;
        hitboxTried = true;
        try {
            Class<?> c = Class.forName(VB_CLASS);
            vbClass = c;
            Field f = c.getDeclaredField("hitbox");
            f.setAccessible(true);
            hitboxField = f;
        } catch (Throwable ignored) {
            hitboxField = null;
        }
    }

    /** 공허의 꽃 엔티티인가 (클래스 이름 기준). */
    public static boolean isVoidBlossom(Entity e) {
        if (e == null) return false;
        initHitbox();
        if (vbClass != null && vbClass.isInstance(e)) return true;
        try {
            return e.getClass().getName().equals(VB_CLASS);
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * 공허의 꽃 동기화 hitbox id (0 Idle · 1 Spike · 2 Petal · 3 SPIKE_WAVE1 · 4 SPIKE_WAVE2 · 5 SPIKE_WAVE3 · 6 Spore).
     * 공허의 꽃이 아니거나 읽지 못하면 -1.
     */
    public static int hitboxId(Entity e) {
        if (e == null) return -1;
        initHitbox();
        if (hitboxField == null) return -1;
        try {
            Object acc = hitboxField.get(null);
            if (!(acc instanceof EntityDataAccessor)) return -1;
            SynchedEntityData data = e.getEntityData();
            if (data == null) return -1;
            Object v = data.get((EntityDataAccessor<?>) acc);
            if (v instanceof Number) return ((Number) v).intValue();
            return -1;
        } catch (Throwable t) {
            return -1;
        }
    }

    /** SporeBallProjectile.impacted — 착탄 후 폭발 예고 단계인지 (아니면 false). */
    public static boolean projectileImpacted(Entity e) {
        if (e == null) return false;
        try {
            Class<?> c = e.getClass();
            while (c != null && c != Object.class) {
                if (c.getName().endsWith(".SporeBallProjectile")) {
                    Field f = c.getDeclaredField("impacted");
                    f.setAccessible(true);
                    return f.getBoolean(e);
                }
                c = c.getSuperclass();
            }
        } catch (Throwable ignored) {}
        return false;
    }

    /** 브리지 준비 상태 (진단용) — hitbox 필드를 읽을 수 있으면 true. */
    public static boolean available() {
        initHitbox();
        return hitboxField != null;
    }
}
