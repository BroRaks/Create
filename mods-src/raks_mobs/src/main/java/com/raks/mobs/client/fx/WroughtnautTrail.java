package com.raks.mobs.client.fx;

import com.bobmowzie.mowziesmobs.client.model.entity.ModelWroughtnaut;
import com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut;
import com.ilexiconn.llibrary.server.animation.Animation;
import com.ilexiconn.llibrary.server.animation.IAnimatedEntity;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.Vec3;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ⚔️ 강철 기사 전용 모션 — 무기 궤적 리본 표본 버퍼 (클라 전용 · 2026-12-31).
 *
 *  · WroughtnautTrailMixin(RenderWroughtnaut.render RETURN) 이 매 렌더 프레임마다
 *    axeBladeRight / axeBladeLeft 의 월드 위치(getWorldPos)를 표본으로 쌓는다.
 *  · 표본은 RRPG 강철 기사(rrpg_boss_knight 태그) + 전용 모션(RUSH/LEAP/CYCLONE/TWIN)과
 *    원작 360° 회전 베기(ATTACK_THRICE · 59틱 — 원작 콤보 3타 + 커스텀 차징 SPIN 공용)의
 *    '타격 구간'에서만 채집한다 — 생활 월드 자연 개체·그 외 원작 모션은 0%.
 *  · 실제 그리기는 RaksFxRenderer.drawWroughtnautTrails 가 camera-relative 리본으로 수행.
 *    색: style 0 = 백금(#FFF3D0)→금(#FFE07A) · style 1 = 금(#FFE07A)→앰버(#FFB14A) (역회전 2타).
 *  · KN-4 횡베기 · KN-3 2연속 회전(96) · 원작 ATTACK_THRICE(59) 는 바닥 장판 0 — 이 리본이 유일한 시각 표현이다.
 *    (2026-12-31 형락님 선택: "KN-3 + 원작 360° 회전 모두 바닥 장판 제거 · 도끼 리본만")
 *  · TTL 550ms(타격 구간 표본) — 궤적 잔상이 자연 소멸한다.
 */
public final class WroughtnautTrail {
    private WroughtnautTrail() {}

    public static final long TTL_NS = 550_000_000L;
    private static final long MIN_STEP_NS = 6_000_000L;
    private static final int MAX_PER_TRAIL = 72;

    public static final class Sample {
        public final double x, y, z;
        public final long tNs;
        public final int styleBit;

        Sample(double x, double y, double z, long tNs, int styleBit) {
            this.x = x; this.y = y; this.z = z; this.tNs = tNs; this.styleBit = styleBit;
        }
    }

    public static final class Trail {
        public final int styleBit;
        public final List<Sample> samples;

        Trail(int styleBit, List<Sample> samples) {
            this.styleBit = styleBit;
            this.samples = samples;
        }
    }

    /** key = entityId * 16 + blade(0/1) * 2 + styleBit */
    private static final Map<Long, ArrayDeque<Sample>> TRAILS = new ConcurrentHashMap<>();

    // 원작 ATTACK_THRICE(59틱) 회전 구간 — 원작 ModelWroughtnaut.animate 키프레임
    //   start(0)+start(15)+static(6) 뒤 startKeyframe(12) rootBox ±2π 회전 = tick 21..33 (판정 tick 24).
    //   (llibrary 키프레임 합 15+6+12+0+11+15 = 59)
    public static final int THRICE_SPIN_FROM = 21;
    public static final int THRICE_SPIN_TO = 33;

    /**
     * 애니메이션 duration·틱 → 궤적 스타일. 타격 구간이 아니면 -1.
     *  · RUSH(72)    20..31   style 0  (전진 베기)
     *  · LEAP(84)    22..42   style 0  (도약 상승 호 + 수직 낙하)
     *  · CYCLONE(96) 18..30   style 0 (1회전) · 46..58 style 1 (역회전 2회전)   ← KN-3 바닥 장판 제거 후 유일한 시각
     *  · TWIN(58)    14..24   style 0 (1타)   · 24..36 style 1 (2타 역베기)
     *  · 원작 ATTACK_THRICE(59) 21..33 style 0 (360° 회전 1바퀴)                 ← 원작 3연속 콤보 3타 + 커스텀 SPIN 공용
     */
    public static int styleAt(int duration, int tick) {
        switch (duration) {
            case 72: return (tick >= 20 && tick <= 31) ? 0 : -1;
            case 84: return (tick >= 22 && tick <= 42) ? 0 : -1;
            case 96:
                if (tick >= 18 && tick <= 30) return 0;
                if (tick >= 46 && tick <= 58) return 1;
                return -1;
            case 58:
                if (tick >= 14 && tick <= 24) return 0;
                if (tick >= 24 && tick <= 36) return 1;
                return -1;
            case 59:
                return (tick >= THRICE_SPIN_FROM && tick <= THRICE_SPIN_TO) ? 0 : -1;
            default: return -1;
        }
    }

    /** RenderWroughtnaut.render RETURN 진입점 — 실패해도 절대 예외를 던지지 않는다. */
    public static void sample(Entity entity, Object modelObj, float partialTick) {
        try {
            if (entity == null || !(modelObj instanceof ModelWroughtnaut)) return;
            if (!(entity instanceof IAnimatedEntity) || !(entity instanceof EntityWroughtnaut)) return;
            if (!entity.getTags().contains(WroughtnautFxHook.BOSS_TAG)) return;
            if (entity.level() == null || !entity.level().isClientSide) return;
            IAnimatedEntity anim = (IAnimatedEntity) entity;
            Animation a = anim.getAnimation();
            if (a == null || a == IAnimatedEntity.NO_ANIMATION) return;
            int style = styleAt(a.getDuration(), anim.getAnimationTick());
            if (style < 0) return;
            ModelWroughtnaut<?> model = (ModelWroughtnaut<?>) modelObj;
            Vec3 r = model.axeBladeRight.getWorldPos(entity, partialTick);
            Vec3 l = model.axeBladeLeft.getWorldPos(entity, partialTick);
            long now = System.nanoTime();
            if (r != null) append(entity.getId(), 0, style, r.x, r.y, r.z, now);
            if (l != null) append(entity.getId(), 1, style, l.x, l.y, l.z, now);
        } catch (Throwable ignored) {}
    }

    private static void append(int entityId, int blade, int styleBit, double x, double y, double z, long now) {
        long key = ((long) entityId) * 16L + blade * 2L + styleBit;
        ArrayDeque<Sample> q = TRAILS.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            Sample last = q.peekLast();
            if (last != null && now - last.tNs < MIN_STEP_NS) {
                q.pollLast();
            }
            q.addLast(new Sample(x, y, z, now, styleBit));
            while (q.size() > MAX_PER_TRAIL) q.pollFirst();
        }
    }

    public static void prune(long now) {
        Iterator<Map.Entry<Long, ArrayDeque<Sample>>> it = TRAILS.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<Long, ArrayDeque<Sample>> e = it.next();
            ArrayDeque<Sample> q = e.getValue();
            synchronized (q) {
                while (!q.isEmpty() && now - q.peekFirst().tNs > TTL_NS) q.pollFirst();
                if (q.isEmpty()) it.remove();
            }
        }
    }

    public static boolean hasActive(long now) {
        prune(now);
        return !TRAILS.isEmpty();
    }

    /** 현재 살아 있는 표본 묶음 복사본(렌더용). */
    public static List<Trail> snapshot(long now) {
        List<Trail> out = new ArrayList<>();
        for (Map.Entry<Long, ArrayDeque<Sample>> e : TRAILS.entrySet()) {
            ArrayDeque<Sample> q = e.getValue();
            synchronized (q) {
                if (q.isEmpty()) continue;
                Sample last = q.peekLast();
                if (now - last.tNs > TTL_NS) continue;
                List<Sample> list = new ArrayList<>(q.size());
                for (Sample s : q) {
                    if (now - s.tNs <= TTL_NS) list.add(s);
                }
                if (list.size() >= 2) out.add(new Trail(last.styleBit, list));
            }
        }
        return out;
    }

    /** 전투 종료·차원 이탈 정리용. */
    public static void clear() {
        TRAILS.clear();
    }
}
