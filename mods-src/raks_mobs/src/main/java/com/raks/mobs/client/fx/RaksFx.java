package com.raks.mobs.client.fx;

import com.raks.mobs.ModSounds;
import com.raks.mobs.client.combat.CombatHitstop;
import net.minecraft.client.Minecraft;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;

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

    public static final int SHAPE_CIRCLE = 0;   // 원형 장판 (예고) — 고대비 테두리 + 안쪽→바깥으로 차오름
    public static final int SHAPE_RING = 1;     // 도넛 링 (지진 파동)
    public static final int SHAPE_CONE = 2;     // 부채꼴 (휩쓸기)
    public static final int SHAPE_LINE = 3;     // 직선 (탄막 궤적)
    public static final int SHAPE_SAFE = 4;     // 청록 안전 구역
    public static final int IMPACT_CIRCLE = 5;  // 충격파 확산 (원)
    public static final int IMPACT_CONE = 6;    // 충격파 확산 (부채꼴)
    public static final int IMPACT_RING = 7;    // 충격파 확산 (링)
    // ── 2026-12-24 연속 포자 포격 (Volley Barrage) ──
    //   바닥 장판(안쪽→바깥 채움 + 고대비 테두리) + 하늘에서 떨어지는 점선 궤적 · 발광 구체를 한 효과로 그린다.
    //   inner = 하늘 높이(블록) · w = 사선 가로 오프셋 · dirRad = 타일 중심→하늘 방향 · r = 장판 반경
    public static final int SHAPE_VOLLEY_AIM = 8;   // 조준 포격 — 진홍 타일 + 황금 링(고정 전 추적 가능)
    public static final int SHAPE_VOLLEY_AREA = 9;  // 광역 포자 장판 — 네온 보라/마젠타

    // ── RRPG 독자 전투모션 3D 참격 이미지 (고해상도 알파 텍스처 · 2026-12-24) ──
    public static final int FX_SLASH = 20;      // 휘어지는 참격 아크 리본 (원호 스윕)
    public static final int FX_HITFLASH = 21;   // 적중 스타 플래시 (카메라 빌보드)
    public static final int FX_SHOCKRING = 22;  // 확산 충격파 링 (카메라 빌보드)
    public static final int FX_CRITSPARK = 23;  // 4각 크리티컬 스파크 (회전 빌보드)
    public static final int FX_PARRY = 24;      // 금빛 저스트 패링 섬광 (이중 링 + 십자 광선 + 코어)

    // ── 무기군 분류 (참격 아크 모양·색상 · 1인칭 모션 공용 — KubeJS RpgWeaponFx_Server 의 cmWeaponClass 와 동일) ──
    public static final int WC_SWORD = 0;       // 한손검 (검방·부적검 포함) — 은빛·청백 사선 초승달
    public static final int WC_GREATSWORD = 1;  // 대검 — 황금/진홍 광역 호 + 잔상 파편
    public static final int WC_DAGGER = 2;      // 단검·쌍도 — 보라/청록 교차 X 참격 쌍선
    public static final int WC_SPEAR = 3;       // 창·도끼창 — 직선 찌르기 스파이크 + 회전 휩쓸기
    public static final int WC_MACE = 4;        // 둔기·망치 — 황토/금빛 원형 충격파
    public static final int WC_STAFF = 5;       // 지팡이·마도서·부적 — 청록/보라 마법 궤적 + 별빛 스파크

    public static final String DIM_BOSS = "kubejs:rrpg_boss";

    public static final class Fx {
        public final int shape;
        public final String dim;
        public double x, z;
        public final double y;
        public final double r, inner, w;
        public final double halfRad, dirRad;
        public final long startNanos, durNanos;
        public final int color;
        // 전투모션 전용: sweep(호 전체 각도 rad) · tilt(사선 기울기 rad) · pitch(시선 상하 rad) · dir(±1 스윕 방향) · wk(무기군)
        public final double sweep, tilt, pitch, dir;
        public final int wk;
        // 연속 포격 전용 — key: 조준 타일 추적 갱신용 키 · locked: 착탄 0.7초 전 위치 고정 표시
        public volatile String key = "";
        public volatile boolean locked = false;

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color, 0, 0, 0, 1, 0);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color, sweep, tilt, pitch, dir, 0);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir, int wk) {
            this.shape = shape; this.dim = dim == null ? "" : dim;
            this.x = x; this.y = y; this.z = z;
            this.r = r; this.inner = inner; this.w = w;
            this.halfRad = halfRad; this.dirRad = dirRad;
            this.startNanos = startNanos; this.durNanos = Math.max(50_000_000L, durNanos);
            this.color = color & 0xFFFFFF;
            this.sweep = sweep; this.tilt = tilt; this.pitch = pitch; this.dir = dir;
            this.wk = Math.max(0, Math.min(WC_STAFF, wk));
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
        public volatile String id = "";
        public volatile String dim = "";
        public volatile double x, y, z, radius, height;
    }

    private static volatile String currentDim = "";
    private static final List<Fx> EFFECTS = new CopyOnWriteArrayList<>();
    private static final Map<String, Portal> PORTALS = new ConcurrentHashMap<>();
    private static final Map<String, Fx> KEYED = new ConcurrentHashMap<>();

    // ── 2026-12-24 타격감 개편 — 미세 카메라 흔들림(임팩트 셰이크) ──
    //   RaksFxRenderer 가 ViewportEvent.ComputeCameraAngles 에서 shakeOffset 을 더한다.
    //   hitFlash(실제 적중, size>=0.9) · bossImpact() 가 발동한다. 절대 마감 시각으로만 관리(최대 1.2초).
    private static volatile long shakeStartNs = 0L;
    private static volatile long shakeUntilNs = 0L;
    private static volatile double shakePowerDeg = 0.0;

    public static void shake(double powerDeg, double ms) {
        long now = System.nanoTime();
        double p = clampD(powerDeg, 0.0, 2.5, 0.0);
        if (p <= 0.0) return;
        long dur = (long) (clampD(ms, 0.0, 1200.0, 0.0) * 1_000_000.0);
        long end = now + dur;
        if (end > shakeUntilNs) {
            shakeStartNs = now;
            shakeUntilNs = end;
            shakePowerDeg = p;
        }
    }

    public static long shakeStartNs() { return shakeStartNs; }
    public static long shakeUntilNs() { return shakeUntilNs; }
    public static double shakePowerDeg() { return shakePowerDeg; }
    public static void clearShake() { shakeUntilNs = 0L; shakeStartNs = 0L; shakePowerDeg = 0.0; }

    /** 적중 순간(클라) — 거리에 따라 감쇠한 타격 사운드를 월드 위치에 재생. */
    private static void playHitSound(double x, double y, double z, boolean crit) {
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.level == null || mc.player == null) return;
            SoundEvent ev = crit ? ModSounds.COMBAT_HIT_CRIT.get() : ModSounds.COMBAT_HIT.get();
            if (ev == null) return;
            double d = Math.sqrt(mc.player.distanceToSqr(x, y, z));
            float vol = (float) Math.max(0.3, Math.min(1.0, 1.0 - d / 36.0));
            float pitch = crit ? 0.98F : (0.92F + (float) Math.random() * 0.12F);
            mc.level.playLocalSound(x, y, z, ev, SoundSource.PLAYERS, vol, pitch, false);
        } catch (Throwable ignored) {}
    }

    /** 현재 보고 있는 차원 (KubeJS 가 클라 틱마다 호출). 차원이 바뀌면 다른 차원 장판은 정리. */
    public static void setDim(String dim) {
        String d = dim == null ? "" : dim;
        if (d.equals(currentDim)) return;
        currentDim = d;
        final String nd = d;
        EFFECTS.removeIf(f -> !f.dim.equals(nd));
        KEYED.clear();
    }

    public static String getDim() { return currentDim; }

    public static void clearEffects() { EFFECTS.clear(); KEYED.clear(); }

    /** 검선 리본 트레일 초기화(차원 전환·로그아웃 정리용). */
    public static void clearTrail() { WeaponTrail.clear(); }

    public static void clearPortals() { PORTALS.clear(); }

    public static void clearAll() { EFFECTS.clear(); PORTALS.clear(); KEYED.clear(); }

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

    // ── 2026-12-24 연속 포자 포격 — 바닥 장판 + 하늘 궤적/낙하 구체 ─────────
    /** 조준 포격 타일 (키잉) — 같은 key 로 다시 부르면 위치만 갱신하고 진행도는 유지한다. */
    public static void teleVolleyAimKeyed(String key, double x, double y, double z, double r,
                                          double skyH, double tilt, double dirRad,
                                          double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        String k = key == null ? "" : key;
        Fx ex = k.isEmpty() ? null : KEYED.get(k);
        if (ex != null && !ex.expired(now)) {
            ex.x = x; ex.z = z;
            return;
        }
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        Fx f = new Fx(SHAPE_VOLLEY_AIM, currentDim, x, y, z, r, skyH, tilt, 0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        f.key = k;
        EFFECTS.add(f);
        if (!k.isEmpty()) KEYED.put(k, f);
        trimEffects();
    }

    /** 광역 포자 포격 타일 — 고정 위치 + 하늘 궤적(시차 delay 지원). */
    public static void teleVolleyArea(double x, double y, double z, double r,
                                      double skyH, double tilt, double dirRad,
                                      double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        Fx f = new Fx(SHAPE_VOLLEY_AREA, currentDim, x, y, z, r, skyH, tilt, 0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        EFFECTS.add(f);
        trimEffects();
    }

    /** 조준 고정 — 착탄 0.7초 전에 타일이 멈춘 순간을 표시(황금 링 맥박). */
    public static void lockVolley(String key) {
        if (key == null) return;
        Fx f = KEYED.get(key);
        if (f != null) f.locked = true;
    }

    /** 키잉 효과 즉시 제거 (중도 취소·정리용). */
    public static void clearFx(String key) {
        if (key == null) return;
        Fx f = KEYED.remove(key);
        if (f != null) EFFECTS.remove(f);
    }

    private static void trimEffects() {
        while (EFFECTS.size() > 192) {
            try { Fx old = EFFECTS.remove(0); if (old != null && !old.key.isEmpty()) KEYED.remove(old.key, old); } catch (Throwable ignored) { break; }
        }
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
        addCombat(shape, x, y, z, r, inner, sweep, dirRad, tilt, pitch, dir, durMs, delayMs, color, WC_SWORD);
    }

    private static void addCombat(int shape, double x, double y, double z, double r, double inner,
                                  double sweep, double dirRad, double tilt, double pitch, double dir,
                                  double durMs, double delayMs, double color, int wk) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(60.0, durMs) * 1_000_000L;
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, 0.0, 0.0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF, sweep, tilt, pitch, dir, wk);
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
        slashArc(x, y, z, yawDeg, pitchDeg, tiltDeg, radius, sweepDeg, dir, durMs, delayMs, color, defaultWk(sweepDeg));
    }

    /**
     * 무기군(wk)을 지정하는 참격 아크 — 부르는 쪽(RpgCombatMotion_Client_v1.js)이 서버 패킷의 wk 를 넘긴다.
     *  wk: 0 한손검 · 1 대검 · 2 단검/쌍도 · 3 창/도끼창 · 4 둔기/망치 · 5 지팡이
     */
    public static void slashArc(double x, double y, double z, double yawDeg, double pitchDeg, double tiltDeg,
                                double radius, double sweepDeg, double dir, double durMs, double delayMs, double color,
                                double wk) {
        // 2026-12-24 — 실시간 「검선」 리본 트레일(WeaponTrail)이 켜져 있으면,
        //   서버 패킷이 늦게 도착해 허공에 동떨어진 호를 띄우던 기존 정적 참격(FX_SLASH)은 그리지 않는다.
        //   (트레일이 없는 경우 — 활/비무기·트레일 미가동 환경 — 에만 폴백으로 남긴다.)
        try {
            if (WeaponTrail.isActive(System.nanoTime())) return;
        } catch (Throwable ignored) {}
        double yaw = Math.toRadians(clampD(yawDeg, -720.0, 720.0, 0.0));
        double pitch = Math.toRadians(clampD(pitchDeg, -85.0, 85.0, 0.0));
        double tilt = Math.toRadians(clampD(tiltDeg, -85.0, 85.0, 0.0));
        double sweep = Math.toRadians(clampD(sweepDeg, 12.0, 220.0, 110.0));
        double r = clampD(radius, 0.3, 6.0, 2.0);
        double d = dir >= 0.0 ? 1.0 : -1.0;
        int w = (int) Math.floor(clampD(wk, 0.0, 5.0, 0.0));
        // 두께(inner = 안쪽 반지름 비율 · 작을수록 굵다) — 무기군별 차별화
        double inner;
        switch (w) {
            case WC_GREATSWORD: inner = 0.34; break;
            case WC_MACE:       inner = 0.32; break;
            case WC_DAGGER:     inner = 0.50; break;
            case WC_SPEAR:      inner = 0.48; break;
            case WC_STAFF:      inner = 0.48; break;
            default:            inner = 0.42; break;
        }
        addCombat(FX_SLASH, x, y, z, r, inner, sweep, yaw, tilt, pitch, d, durMs, delayMs, color, w);
    }

    /** wk 없이 들어온 옛 호출의 기본 무기군 — 좁은 스윕은 찌르기(창), 넓은 스윕은 한손검. */
    private static double defaultWk(double sweepDeg) {
        return sweepDeg < 48.0 ? WC_SPEAR : WC_SWORD;
    }

    /** 적중 스타 플래시 (카메라 빌보드). size>=0.9 = 실제 무기 적중 → 미세 카메라 흔들림 + 짧은 히트스톱 + 묵직한 적중음. */
    public static void hitFlash(double x, double y, double z, double size, double durMs, double delayMs, double color) {
        addCombat(FX_HITFLASH, x, y, z, clampD(size, 0.15, 4.0, 0.9), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
        try {
            if (size >= 0.9) {
                boolean crit = size >= 1.2;
                shake(crit ? 0.45 : 0.24, crit ? 200.0 : 130.0);
                CombatHitstop.trigger(crit ? 58.0 : 30.0);
                playHitSound(x, y, z, crit);
            }
        } catch (Throwable ignored) {}
    }

    /** 확산 충격파 링 (카메라 빌보드). */
    public static void shockRing(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        addCombat(FX_SHOCKRING, x, y, z, clampD(radius, 0.2, 5.0, 1.0), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
    }

    /** 4각 크리티컬 스파크 (회전 빌보드). */
    public static void critSpark(double x, double y, double z, double size, double durMs, double delayMs, double color) {
        addCombat(FX_CRITSPARK, x, y, z, clampD(size, 0.15, 3.5, 0.85), 0, 0, 0, 0, 0, 1, durMs, delayMs, color);
    }

    /** 보스 패턴 · 대검 충격파(클라) — 묵직한 카메라 흔들림을 직접 발동. */
    public static void bossImpact(double powerDeg, double ms) {
        try { shake(clampD(powerDeg, 0.0, 2.0, 0.6), clampD(ms, 0.0, 800.0, 220.0)); } catch (Throwable ignored) {}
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
        p.id = key;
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
        if (!KEYED.isEmpty()) KEYED.entrySet().removeIf(e -> e.getValue().expired(nowNanos));
    }
}
