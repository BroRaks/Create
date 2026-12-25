package com.raks.mobs.client.combat;

import com.raks.mobs.combat.CombatStyle;
import net.minecraft.client.Minecraft;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * RRPG 독자 전투 모션 — 클라이언트 애니메이션 상태 (KubeJS 클라 스크립트가 직접 호출).
 *
 *  · KubeJS `client_scripts/RpgCombatMotion_Client_v1.js` 가 서버 패킷(`rpg:combat_motion`)을 받아
 *    Java.loadClass('com.raks.mobs.client.combat.CombatMotionClient') 의 정적 메서드를 부른다.
 *  · 인자는 전부 double (Rhino 숫자 변환 안전 — RaksFx 와 같은 규칙).
 *  · 엔티티 ID 별로: 스타일 · 스윙 시작/단계/손 · 가드 시작/on · 패링 순간 · 마지막 전투 시각.
 *  · 비전투 자동 납도는 시계로 계산한다: 마지막 전투(스윙·가드·피격·패링) 후 SHEATHE_DELAY_MS(6.5초) 경과 →
 *    납도(등에 매기). 스윙/스킬/우클릭 가드가 들어오면 lastCombatNs 가 갱신돼 즉시 발도된다.
 *  · 생활 월드에서는 호출 자체가 오지 않고(서버가 RRPG 차원에서만 브로드캐스트), 렌더러도 차원을 직접 검사한다.
 */
public final class CombatMotionClient {
    private CombatMotionClient() {}

    public static final long SHEATHE_DELAY_NS = CombatStyle.SHEATHE_DELAY_MS * 1_000_000L;

    public static final class Anim {
        public volatile int style;
        public volatile boolean guard;
        public volatile long guardStartNs;
        public volatile long lastCombatNs;
        public volatile long swingStartNs;
        public volatile long swingDurNs;
        public volatile int swingStage;
        public volatile int swingHand;
        public volatile long parryNs;
        public volatile long guardHitNs;
        public volatile boolean seen;
        // ── 회피기(스텝·구르기) ──
        public volatile long dodgeStartNs;
        public volatile long dodgeDurNs;
        public volatile int dodgeKind;   // 0 = step · 1 = roll
        public volatile int dodgeDir;    // 0 = 앞 · 1 = 뒤 · 2 = 좌 · 3 = 우
        // ── 스킬 전용 스윙 모션(가로 베기 등) — 2026-12-25 ──
        public volatile long skillStartNs;
        public volatile long skillDurNs;
        public volatile int skillKind;   // 0 = 수평 가로 베기(전사 whirl_slash 계열)
    }

    private static final Map<Integer, Anim> MAP = new ConcurrentHashMap<>();

    public static Anim animOf(int entityId) {
        return MAP.get(entityId);
    }

    public static Anim obtain(int entityId) {
        return MAP.computeIfAbsent(entityId, k -> new Anim());
    }

    private static Anim animFor(double eid) {
        int id = (int) Math.floor(eid);
        if (id < 0) return null;
        return obtain(id);
    }

    private static long msToNs(double ms) {
        if (Double.isNaN(ms) || Double.isInfinite(ms)) return 0L;
        double clamped = Math.max(0.0, Math.min(5000.0, ms));
        return (long) (clamped * 1_000_000.0);
    }

    /** 서버 swing 패킷 → 스윙 애니메이션 시작 (stage 0..5 · hand 0=오른손/1=왼손/2=양손).
     *  2026-12-25: 쌍도(DUAL)가 6콤보 순환으로 늘어 stage 0..5 를 그대로 보관한다. */
    public static void onSwing(double eid, double style, double stage, double hand, double durMs) {
        try {
            Anim a = animFor(eid);
            if (a == null) return;
            long now = System.nanoTime();
            a.style = (int) Math.max(0, Math.min(15, style));
            a.swingStage = (int) Math.max(0, Math.min(5, stage));
            a.swingHand = (int) Math.max(0, Math.min(2, hand));
            a.swingStartNs = now;
            a.swingDurNs = Math.max(120_000_000L, msToNs(durMs)); // 최소 120ms
            a.lastCombatNs = now;
            a.seen = true;
            a.skillDurNs = 0L;   // 평타 스윙이 오면 진행 중이던 스킬 모션은 종료
            // 2026-12-25 — 새 스윙 시작: 이전 스윙의 검선 리본을 즉시 비운다(이전 궤적과 직선으로 이어지는 스파이크 방지)
            try {
                int id = (int) Math.floor(eid);
                com.raks.mobs.client.fx.WeaponTrail.clearEntity(id * 2);
                com.raks.mobs.client.fx.WeaponTrail.clearEntity(id * 2 + 1);
            } catch (Throwable ignored) {}
        } catch (Throwable ignored) {}
    }

    /**
     * 서버 skill_swing 패킷 → 스킬 전용 스윙 모션 시작 (2026-12-25).
     * kind: 0 = 수평 가로 베기(전사 whirl_slash 계열 스킬 — 검 휘두르기 · 넓게 베기 · 수호 회전베기 · 거인 횡베기 등).
     * durMs: 모션 길이(ms). 1인칭·3인칭 모두 이 시간을 진행도 0..1 로 쓴다(평타의 바닐라 swingTime 과 무관).
     */
    public static void onSkillSwing(double eid, double style, double kind, double durMs) {
        try {
            Anim a = animFor(eid);
            if (a == null) return;
            long now = System.nanoTime();
            a.skillKind = (int) Math.max(0, Math.min(3, kind));
            a.skillStartNs = now;
            a.skillDurNs = Math.max(160_000_000L, msToNs(durMs));
            if (style > 0.5) a.style = (int) Math.max(0, Math.min(15, style));
            a.lastCombatNs = now;
            a.seen = true;
            try {
                int id = (int) Math.floor(eid);
                com.raks.mobs.client.fx.WeaponTrail.clearEntity(id * 2);
                com.raks.mobs.client.fx.WeaponTrail.clearEntity(id * 2 + 1);
            } catch (Throwable ignored) {}
        } catch (Throwable ignored) {}
    }

    /** 서버 guard 패킷 → 가드 자세 on/off. on 일 때 처음 진입이면 가드 시작 시각 기록. */
    public static void onGuard(double eid, double on, double style) {
        try {
            Anim a = animFor(eid);
            if (a == null) return;
            boolean wantOn = on > 0.5;
            int st = (int) Math.max(0, Math.min(15, style));
            if (wantOn) {
                if (!a.guard) a.guardStartNs = System.nanoTime();
                a.guard = true;
                a.style = st;
                a.lastCombatNs = System.nanoTime();
            } else {
                a.guard = false;
            }
            a.seen = true;
        } catch (Throwable ignored) {}
    }

    /** 서버 parry 패킷 → 금빛 패링 섬광 자세 + (내 캐릭터면) 짧은 히트스톱. */
    public static void onParry(double eid, double style) {
        try {
            Anim a = animFor(eid);
            long now = System.nanoTime();
            if (a != null) {
                a.parryNs = now;
                a.lastCombatNs = now;
                if (style > 0.5) a.style = (int) Math.min(15, style);
                a.seen = true;
            }
            Minecraft mc = Minecraft.getInstance();
            if (mc != null && mc.player != null && mc.player.getId() == (int) Math.floor(eid)) {
                CombatHitstop.trigger(CombatStyle.PARRY_HITSTOP_MS);
            }
        } catch (Throwable ignored) {}
    }

    /** 일반 가드 성공(피해 경감) → 가드 자세 유지 + 짧은 반동. */
    public static void onGuardHit(double eid, double style) {
        try {
            Anim a = animFor(eid);
            if (a == null) return;
            long now = System.nanoTime();
            a.guardHitNs = now;
            a.lastCombatNs = now;
            if (style > 0.5) a.style = (int) Math.min(15, style);
            a.seen = true;
        } catch (Throwable ignored) {}
    }

    /**
     * 서버 dodge 패킷 → 회피 모션 시작 (kubejs 클라 스크립트가 수신/로컬 예측으로 호출).
     * kind: 0 = step(스텝) · 1 = roll(구르기), dir: 0 앞 · 1 뒤 · 2 좌 · 3 우, durMs: 지속 시간.
     * 같은 종류가 90ms 안에 다시 오면(로컬 예측 + 서버 브로드캐스트 중복) 시작 시각을 유지한다.
     */
    public static void onDodge(double eid, double kind, double dir, double durMs) {
        try {
            Anim a = animFor(eid);
            if (a == null) return;
            long now = System.nanoTime();
            int k = kind > 0.5 ? 1 : 0;
            int d = (int) Math.floor(dir);
            if (d < 0 || d > 3) d = 0;
            if (a.dodgeDurNs > 0L && a.dodgeKind == k && a.dodgeDir == d && now - a.dodgeStartNs < 90_000_000L) {
                a.lastCombatNs = now;
                a.seen = true;
                return;
            }
            a.dodgeKind = k;
            a.dodgeDir = d;
            a.dodgeStartNs = now;
            a.dodgeDurNs = Math.max(120_000_000L, msToNs(durMs));
            a.lastCombatNs = now;
            a.seen = true;
        } catch (Throwable ignored) {}
    }

    /** 납도(=비전투 수납) 여부. liveStyle 은 지금 손에 든 아이템으로 판정한 스타일(NONE=0). */
    public static boolean isSheathed(int entityId, int liveStyle, long nowNs) {
        if (liveStyle == CombatStyle.NONE) return false;
        Anim a = MAP.get(entityId);
        if (a == null) return true; // 처음 본 순간부터 비전투 납도 자세
        if (a.guard) return false;
        if (a.skillDurNs > 0L && nowNs - a.skillStartNs >= 0L && nowNs - a.skillStartNs < a.skillDurNs + 90_000_000L) return false;
        if (a.swingDurNs > 0L && nowNs - a.swingStartNs < a.swingDurNs + 90_000_000L) return false;
        if (nowNs - a.parryNs < 420_000_000L) return false;
        if (a.dodgeDurNs > 0L && nowNs - a.dodgeStartNs >= 0L && nowNs - a.dodgeStartNs < a.dodgeDurNs + 120_000_000L) return false;
        if (a.lastCombatNs > 0L && nowNs - a.lastCombatNs < SHEATHE_DELAY_NS) return false;
        if (a.lastCombatNs == 0L) return true;
        return true;
    }

    public static void clear() {
        MAP.clear();
        CombatHitstop.clear();
    }

    /** 디버그/QA 용 상태 스냅샷 (double[]). */
    public static double[] snapshot(double eid) {
        Anim a = MAP.get((int) Math.floor(eid));
        if (a == null) return new double[] {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0};
        return new double[] {
                a.style, a.guard ? 1 : 0, a.guardStartNs, a.lastCombatNs,
                a.swingStage, a.swingHand, a.swingStartNs, a.swingDurNs,
                a.parryNs, a.guardHitNs, a.seen ? 1 : 0
        };
    }

    public static double count() {
        return MAP.size();
    }
}
