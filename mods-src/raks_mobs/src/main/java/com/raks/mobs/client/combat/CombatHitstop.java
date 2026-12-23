package com.raks.mobs.client.combat;

/**
 * 저스트 패링 순간의 짧은 히트스톱(≈80ms) — 클라이언트 틱만 잠깐 멈춰 타격 정지감을 낸다.
 *
 *  · `MinecraftMixin` 이 Minecraft.tick() HEAD 에서 active() 를 보고 취소한다.
 *  · 시간은 System.nanoTime 절대 마감으로만 관리하고 최대 150ms 로 제한한다 — 영구 정지 불가.
 *  · 월드 이탈/로그아웃 시 clear().
 */
public final class CombatHitstop {
    private CombatHitstop() {}

    private static volatile long untilNs = 0L;

    public static void trigger(double ms) {
        long now = System.nanoTime();
        double m = Double.isNaN(ms) ? 0.0 : Math.max(0.0, Math.min(150.0, ms));
        long target = now + (long) (m * 1_000_000.0);
        if (target > untilNs) untilNs = target;
    }

    public static boolean active() {
        return System.nanoTime() < untilNs;
    }

    public static void clear() {
        untilNs = 0L;
    }
}
