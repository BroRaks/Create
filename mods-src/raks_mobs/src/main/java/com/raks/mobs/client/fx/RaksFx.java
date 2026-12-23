package com.raks.mobs.client.fx;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * raks_mobs 독자 3D 포탈 · 레이드 바닥 장판 공용 상태/API (클라이언트 전용).
 *
 *  · KubeJS 클라이언트 스크립트(client_scripts/BossDungeon_Client_v1.js ·
 *    RpgBossSpore_Client_v1.js)가 Java.loadClass('com.raks.mobs.client.fx.RaksFx') 로
 *    정적 메서드를 직접 호출한다. (모든 인자는 double — Rhino 숫자 변환 안전)
 *  · 실제 그리기는 RaksFxRenderer 가 RenderLevelStageEvent(AFTER_PARTICLES) 에서 한다.
 *  · 텍스처: assets/raks_mobs/textures/fx/*.png (오리지널 생성물 · 바닐라 보라 포탈 0%)
 */
public final class RaksFx {
    private RaksFx() {}

    public static final int SHAPE_CIRCLE = 0;   // 원형 장판 (예고) — 바깥→안쪽으로 차오름
    public static final int SHAPE_RING = 1;     // 도넛 링 (지진 파동)
    public static final int SHAPE_CONE = 2;     // 부채꼴 (휩쓸기)
    public static final int SHAPE_LINE = 3;     // 직선 (탄막 궤적)
    public static final int SHAPE_SAFE = 4;     // 청록 안전 구역
    public static final int IMPACT_CIRCLE = 5;  // 충격파 확산 (원)
    public static final int IMPACT_CONE = 6;    // 충격파 확산 (부채꼴)
    public static final int IMPACT_RING = 7;    // 충격파 확산 (링)

    // ── RRPG 독자 전투모션 3D 참격 이미지 (고해상도 알파 텍스처 · 2026-12-24) ──
    public static final int FX_SLASH = 20;      // 휘어지는 참격 아크 리본 (원호 스윕)
    public static final int FX_HITFLASH = 21;   // 적중 스타 플래시 (카메라 빌보드)
    public static final int FX_SHOCKRING = 22;  // 확산 충격파 링 (카메라 빌보드)
    public static final int FX_CRITSPARK = 23;  // 4각 크리티컬 스파크 (회전 빌보드)
    public static final int FX_PARRY = 24;      // 금빛 저스트 패링 섬광 (이중 링 + 십자 광선 + 코어)

    public static final String DIM_BOSS = "kubejs:rrpg_boss";

    public static final class Fx {
        public final int shape;
        public final String dim;
        public final double x, y, z;
        public final double r, inner, w;
        public final double halfRad, dirRad;
        public final long startNanos, durNanos;
        public final int color;
        // 전투모션 전용: sweep(호 전체 각도 rad) · tilt(사선 기울기 rad) · pitch(시선 상하 rad) · dir(±1 스윕 방향)
        public final double sweep, tilt, pitch, dir;

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color, 0, 0, 0, 1);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir) {
            this.shape = shape; this.dim = dim == null ? "" : dim;
            this.x = x; this.y = y; this.z = z;
            this.r = r; this.inner = inner; this.w = w;
            this.halfRad = halfRad; this.dirRad = dirRad;
            this.startNanos = startNanos; this.durNanos = Math.max(50_000_000L, durNanos);
            this.color = color & 0xFFFFFF;
            this.sweep = sweep; this.tilt = tilt; this.pitch = pitch; this.dir = dir;
        }

        public boolean ready(long now) { return now >= startNanos; }
        public boolean expired(long now) { return now > startNanos + durNanos; }
        public float progress(long now) {
            if (now <= startNanos) return 0F;
            long end = startNanos + durNanos;
            if (now >= end) return 1F;
            return (float) ((now - startNanos) / (double) durNanos);
        }
    }

    public static final class Portal {
        public volatile String dim = "";
        public volatile double x, y, z, radius, height;
    }

    private static volatile String currentDim = "";
    private static final List<Fx> EFFECTS = new CopyOnWriteArrayList<>();
    private static final Map<String, Portal> PORTALS = new ConcurrentHashMap<>();

    /** 현재 보고 있는 차원 (KubeJS 가 클라 틱마다 호출). 차원이 바뀌면 다른 차원 장판은 정리. */
    public static void setDim(String dim) {
        String d = dim == null ? "" : dim;
        if (d.equals(currentDim)) return;
        currentDim = d;
        final String nd = d;
        EFFECTS.removeIf(f -> !f.dim.equals(nd));
    }

    public static String getDim() { return currentDim; }

    public static void clearEffects() { EFFECTS.clear(); }

    public static void clearPortals() { PORTALS.clear(); }

    public static void clearAll() { EFFECTS.clear(); PORTALS.clear(); }

    public static int activeCount() { return EFFECTS.size(); }

    public static int portalCount() { return PORTALS.size(); }

    private static void add(int shape, double x, double y, double z, double r, double inner, double w,
                            double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        double halfRad = Math.toRadians(Math.max(0.0, Math.min(180.0, halfDeg)));
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, w, halfRad, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        EFFECTS.add(f);
        while (EFFECTS.size() > 192) {
            try { EFFECTS.remove(0); } catch (Throwable ignored) { break; }
        }
    }

    // ── 예고 장판 ──────────────────────────────────────────────────
    public static void teleCircle(double x, double y, double z, double r, double durMs, double delayMs, double color) {
        add(SHAPE_CIRCLE, x, y, z, r, 0, 0, 0, 0, durMs, delayMs, color);
    }

    public static void teleRing(double x, double y, double z, double inner, double outer, double durMs, double delayMs, double color) {
        add(SHAPE_RING, x, y, z, outer, inner, 0, 0, 0, durMs, delayMs, color);
    }

    public static void teleCone(double x, double y, double z, double radius, double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        add(SHAPE_CONE, x, y, z, radius, 0, 0, halfDeg, dirRad, durMs, delayMs, color);
    }

    public static void teleLine(double x, double y, double z, double length, double width, double dirRad, double durMs, double delayMs, double color) {
        add(SHAPE_LINE, x, y, z, length, 0, width, 0, dirRad, durMs, delayMs, color);
    }

    public static void teleSafe(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        add(SHAPE_SAFE, x, y, z, radius, 0, 0, 0, 0, durMs, delayMs, color);
    }

    // ── 충격파 ─────────────────────────────────────────────────────
    public static void impactCircle(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        add(IMPACT_CIRCLE, x, y, z, radius, 0, 0, 0, 0, durMs, delayMs, color);
    }

    public static void impactCone(double x, double y, double z, double radius, double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        add(IMPACT_CONE, x, y, z, radius, 0, 0, halfDeg, dirRad, durMs, delayMs, color);
    }

    public static void impactRing(double x, double y, double z, double inner, double outer, double durMs, double delayMs, double color) {
        add(IMPACT_RING, x, y, z, outer, inner, 0, 0, 0, durMs, delayMs, color);
    }

    // ── RRPG 독자 전투모션 3D 참격 (고해상도 알파 텍스처 이미지) ─────────
    private static void addCombat(int shape, double x, double y, double z, double r, double inner,
                                  double sweep, double dirRad, double tilt, double pitch, double dir,
                                  double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(60.0, durMs) * 1_000_000L;
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, 0.0, 0.0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF, sweep, tilt, pitch, dir);
        EFFECTS.add(f);
        while (EFFECTS.size() > 192) {
            try { EFFECTS.remove(0); } catch (Throwable ignored) { break; }
        }
    }

    private static double clampD(double v, double lo, double hi, double def) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return def;
        return Math.max(lo, Math.min(hi, v));
    }

    /**
     * 휘어지는 참격 아크 리본 (플레이어 전방 원호 · 사선 기울기 · 스윕 애니메이션).
     *  @param yawDeg  플레이어 시선 yaw(도, MC 기준 0=남)
     *  @param pitchDeg 시선 상하각(도, +=아래)
     *  @param tiltDeg 아크 사선 기울기(도, +=왼쪽 위→오른쪽 아래)
     *  @param radius  아크 반지름(블록)
     *  @param sweepDeg 아크 전체 각도(도)
     *  @param dir +1 = 왼쪽→오른쪽 스윕 · -1 = 반대
     */
    public static void slashArc(double x, double y, double z, double yawDeg, double pitchDeg, double tiltDeg,
                                double radius, double sweepDeg, double dir, double durMs, double delayMs, double color) {
        double yaw = Math.toRadians(clampD(yawDeg, -720.0, 720.0, 0.0));
        double pitch = Math.toRadians(clampD(pitchDeg, -85.0, 85.0, 0.0));
        double tilt = Math.toRadians(clampD(tiltDeg, -85.0, 85.0, 0.0));
        double sweep = Math.toRadians(clampD(sweepDeg, 12.0, 220.0, 110.0));
        double r = clampD(radius, 0.3, 6.0, 2.0);
        double d = dir >= 0.0 ? 1.0 : -1.0;
        addCombat(FX_SLASH, x, y, z, r, 0.34, sweep, yaw, tilt, pitch, d, durMs, delayMs, color);
    }

    /** 적중 스타 플래시 (카메라 빌보드). */
    public static void hitFlash(double x, double y, double z, double size, double durMs, double delayMs, double color) {
        addCombat(FX_HITFLASH, x, y, z, clampD(size, 0.15, 4.0, 0.9), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
    }

    /** 확산 충격파 링 (카메라 빌보드). */
    public static void shockRing(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        addCombat(FX_SHOCKRING, x, y, z, clampD(radius, 0.2, 5.0, 1.0), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
    }

    /** 4각 크리티컬 스파크 (회전 빌보드). */
    public static void critSpark(double x, double y, double z, double size, double durMs, double delayMs, double color) {
        addCombat(FX_CRITSPARK, x, y, z, clampD(size, 0.15, 3.5, 0.85), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
    }

    /** 금빛 저스트 패링 섬광 (이중 링 + 십자 광선 + 코어). */
    public static void parryFlash(double x, double y, double z, double yawDeg, double size, double durMs, double delayMs, double color) {
        addCombat(FX_PARRY, x, y, z, clampD(size, 0.3, 4.5, 1.5), 0, 0,
                Math.toRadians(clampD(yawDeg, -720.0, 720.0, 0.0)), 0, 0, 1, durMs, delayMs, color);
    }

    // ── 포탈 (실시간 회전) ──────────────────────────────────────────
    public static void setPortal(String id, String dim, double x, double y, double z, double radius, double height) {
        String key = id == null ? "" : id;
        Portal p = PORTALS.computeIfAbsent(key, k -> new Portal());
        p.dim = dim == null ? "" : dim;
        p.x = x; p.y = y; p.z = z;
        p.radius = Math.max(0.3, radius);
        p.height = Math.max(0.8, height);
    }

    public static void clearPortal(String id) {
        if (id == null) return;
        PORTALS.remove(id);
    }

    static List<Fx> snapshot() { return new ArrayList<>(EFFECTS); }

    static Collection<Portal> portals() { return new ArrayList<>(PORTALS.values()); }

    static void prune(long nowNanos) {
        EFFECTS.removeIf(f -> f.expired(nowNanos));
    }
}
