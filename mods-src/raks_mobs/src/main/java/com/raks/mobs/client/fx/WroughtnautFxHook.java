package com.raks.mobs.client.fx;

import com.ilexiconn.llibrary.server.animation.Animation;
import com.ilexiconn.llibrary.server.animation.IAnimatedEntity;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;

import java.util.List;

/**
 * ⚔️ 강철 기사 (mowziesmobs:ferrous_wroughtnaut) — C안(백금 황금 기사단) 1:1 정확한 피격 칸 바닥 장판 (클라이언트 전용).
 *
 *  WroughtnautFxHookMixin(@Mixin targets=EntityWroughtnaut, remap=false) 이 클라 tick() TAIL 에서 onClientTick 을 부른다.
 *  · 원작 모드의 애니메이션 상태(getAnimation/getAnimationTick · 클라 동기화됨)만 읽는다 — 모드 동작·판정 무변경.
 *  · RRPG 강철 기사 태그(rrpg_boss_knight)가 붙은 개체에만 표시 → 생활 월드 자연 Wroughtnaut 는 100% 원작 그대로.
 *  · 패턴·치수는 WroughtnautPatterns(실측), 셀 계산은 ExactTileGrid — 여기서는 매 클라 틱 현재 패턴을 RaksFx.knightFx 로 민다.
 *  · 합성음 0 · 바닥 파티클 0 · 바깥 장식 테두리 0. (장판은 순수 시각 연출 — 원작 판정을 바꾸지 않는다.)
 */
public final class WroughtnautFxHook {
    private WroughtnautFxHook() {}

    /** RRPG 보스 차원 「강철 성채」 소환 태그 (RpgBossKnight_Server_v1.js BOSS_TAG) */
    public static final String BOSS_TAG = "rrpg_boss_knight";
    /** 키잉 유지 시간(ms) — 매 클라 틱 갱신, 훅이 멈추면 이 시간 뒤 자동 소멸. */
    public static final double TTL_MS = 240.0;
    public static final String KEY_PREFIX = "wn:";

    /** 보스 바라보는 방향(yaw 도) → 판정 기준 방향 라디안 (MC yaw 0=+Z · 전방 = (-sin yaw, cos yaw)). */
    public static double facingRad(double yawDeg) {
        double r = Math.toRadians(yawDeg);
        double fx = -Math.sin(r), fz = Math.cos(r);
        return Math.atan2(fz, fx);
    }

    /**
     * 믹신 진입점 — 클라 tick() TAIL. 실패해도 절대 예외를 던지지 않는다(원작 동작 보호).
     */
    public static void onClientTick(IAnimatedEntity anim, Entity self) {
        try {
            if (anim == null || self == null) return;
            if (self.level() == null || !self.level().isClientSide) return;
            if (self.isRemoved() || !self.isAlive()) return;
            if (!self.getTags().contains(BOSS_TAG)) return;
            Animation a = anim.getAnimation();
            if (a == null || a == IAnimatedEntity.NO_ANIMATION) { resetAnchor(); return; }
            double yaw = self.getYRot();
            try {
                if (self instanceof LivingEntity) yaw = ((LivingEntity) self).yBodyRot;
            } catch (Throwable ignored) {}
            int dur = a.getDuration();
            int tk = anim.getAnimationTick();
            if (WroughtnautPatterns.isMotionDuration(dur)) {
                // 전용 모션(72/84/96/58) — 기준점 고정이 필요하다(권선 예고·3×3 대상 칸).
                boolean fresh = (dur != lastDur) || (tk <= lastTick) || Double.isNaN(anchorX);
                if (fresh) initAnchor(self, dur, yaw);
                double ax = anchorX, az = anchorZ;
                if (dur == WroughtnautPatterns.DUR_CYCLONE) { ax = self.getX(); az = self.getZ(); }
                double cellX = Math.floor(self.getX()) + 0.5;
                double cellZ = Math.floor(self.getZ()) + 0.5;
                List<WroughtnautPatterns.Spec> specs = WroughtnautPatterns.evaluateMotion(dur, tk, ax, az, cellX, cellZ);
                emitSpecs(specs, self.getX(), self.getY(), self.getZ(), yaw);
                lastDur = dur;
                lastTick = tk;
                return;
            }
            resetAnchor();
            emit(self.getX(), self.getY(), self.getZ(), yaw, dur, tk);
        } catch (Throwable ignored) {}
    }

    // ── 전용 모션 기준점(앙커) — 클라 전용 상태. 새 시전(틱 리셋·duration 변경)마다 다시 잡는다. ──
    private static int lastDur = -1;
    private static int lastTick = -1;
    private static double anchorX = Double.NaN, anchorZ = Double.NaN;

    private static void resetAnchor() {
        lastDur = -1;
        lastTick = -1;
        anchorX = Double.NaN;
        anchorZ = Double.NaN;
    }

    /** 새 전용 모션 시전의 기준점: KN-1 = 보스 출발 칸 중심 · KN-2 = 가장 가까운 플레이어 칸 중심 · KN-3 = 보스 위치. */
    private static void initAnchor(Entity self, int dur, double yawDeg) {
        if (dur == WroughtnautPatterns.DUR_LEAP) {
            double[] cell = nearestPlayerCell(self);
            anchorX = cell[0];
            anchorZ = cell[1];
        } else if (dur == WroughtnautPatterns.DUR_RUSH) {
            anchorX = Math.floor(self.getX()) + 0.5;
            anchorZ = Math.floor(self.getZ()) + 0.5;
        } else {
            anchorX = self.getX();
            anchorZ = self.getZ();
        }
    }

    /** KN-2 예고 3×3 중심 — 시전 순간 보스와 가장 가까운 플레이어(16블록 이내)의 블록 칸 중심. */
    private static double[] nearestPlayerCell(Entity self) {
        double bx = Math.floor(self.getX()) + 0.5, bz = Math.floor(self.getZ()) + 0.5;
        try {
            if (self.level() == null) return new double[] { bx, bz };
            List<?> pls = self.level().players();
            double best = 16.0 * 16.0;
            boolean found = false;
            for (int i = 0; i < pls.size(); i++) {
                Object o = pls.get(i);
                if (!(o instanceof Player)) continue;
                Player p = (Player) o;
                if (!p.isAlive()) continue;
                double dx = p.getX() - self.getX(), dz = p.getZ() - self.getZ();
                double d2 = dx * dx + dz * dz;
                if (d2 < best) { best = d2; bx = Math.floor(p.getX()) + 0.5; bz = Math.floor(p.getZ()) + 0.5; found = true; }
            }
            if (!found) { bx = Math.floor(self.getX()) + 0.5; bz = Math.floor(self.getZ()) + 0.5; }
        } catch (Throwable ignored) {}
        return new double[] { bx, bz };
    }

    /** Spec 목록 → RaksFx.knightFx (절대 기준점 오버라이드 지원). */
    private static void emitSpecs(List<WroughtnautPatterns.Spec> specs, double x, double y, double z, double yawDeg) {
        if (specs == null || specs.isEmpty()) return;
        double dirRad = facingRad(yawDeg);
        double gy = Math.floor(y + 0.01);
        for (int i = 0; i < specs.size(); i++) {
            WroughtnautPatterns.Spec s = specs.get(i);
            double px = s.hasAnchor() ? s.ox : x;
            double pz = s.hasAnchor() ? s.oz : z;
            RaksFx.knightFx(KEY_PREFIX + s.key, s.variant, px, gy, pz, dirRad, s.r, s.inner, s.w, s.aux, TTL_MS);
        }
    }

    /**
     * 순수 방출부 — (위치 · 바라보는 yaw · 애니메이션 지속틱 · 애니메이션 틱) → RaksFx.knightFx 로 키잉 등록.
     *  단위 테스트(JVM)는 이 메서드를 마인크래프트 없이 직접 호출한다.
     */
    public static void emit(double x, double y, double z, double yawDeg, int animDuration, int animTick) {
        List<WroughtnautPatterns.Spec> specs = WroughtnautPatterns.evaluate(animDuration, animTick);
        if (specs.isEmpty()) return;
        double dirRad = facingRad(yawDeg);
        double gy = Math.floor(y + 0.01);
        for (int i = 0; i < specs.size(); i++) {
            WroughtnautPatterns.Spec s = specs.get(i);
            RaksFx.knightFx(KEY_PREFIX + s.key, s.variant, x, gy, z, dirRad, s.r, s.inner, s.w, s.aux, TTL_MS);
        }
    }

    /** 테스트·QA 용 — 전용 모션 한 틱의 Spec 목록을 그대로 얻는다. */
    public static List<WroughtnautPatterns.Spec> specsForMotion(int dur, int tick, double ax, double az, double cx, double cz) {
        return WroughtnautPatterns.evaluateMotion(dur, tick, ax, az, cx, cz);
    }
}
