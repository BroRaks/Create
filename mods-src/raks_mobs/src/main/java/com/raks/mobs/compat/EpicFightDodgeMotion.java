package com.raks.mobs.compat;

import com.raks.mobs.network.DodgeMotionPayload;

import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 🤸 Epic Fight 회피기(구르기·스텝) 루트 모션 배율 — 클라이언트 보관소 (2027-01-02).
 *
 *  · 서버 KubeJS(EpicFightAnimBridge.playDodgeAnimation)가 보낸 raks_mobs:dodge_motion 페이로드를
 *    클라 핸들러(RaksMobs.registerPayloads)가 {@link #applyOnClient(DodgeMotionPayload)} 로 넣는다.
 *  · EpicFightAttackNoMoveMixin → EpicFightAttackNoMove.adjustCoord → {@link #scaleFor(int)} 가
 *    DodgeAnimation 의 getCoordVector 반환 좌표(x, z)에 곱한다 → 최종 이동거리 = EF 원본 거리 × 배율 = 스킬 성장표 거리.
 *  · 서버에는 페이로드가 오지 않으므로 맵이 비어 있고 scaleFor 는 항상 1.0(변경 없음).
 *  · 만료(기본 2.6초)가 지나면 자동으로 1.0 으로 돌아가 다른 회피기에 영향이 남지 않는다.
 *  · 어떤 예외도 던지지 않는다.
 */
public final class EpicFightDodgeMotion {
    private EpicFightDodgeMotion() {}

    private static final class Entry {
        final double scale;
        final long expireAt;

        Entry(double scale, long expireAt) {
            this.scale = scale;
            this.expireAt = expireAt;
        }
    }

    private static final ConcurrentHashMap<Integer, Entry> ACTIVE = new ConcurrentHashMap<>();
    private static final double MIN_SCALE = 0.05D;
    private static final double MAX_SCALE = 3.0D;
    private static final int MIN_MS = 200;
    private static final int MAX_MS = 8000;

    /** 클라이언트 수신 처리 — entityId 별 배율을 만료 시각과 함께 등록한다. */
    public static void applyOnClient(DodgeMotionPayload payload) {
        try {
            if (payload == null) return;
            double s = payload.scale();
            if (Double.isNaN(s) || Double.isInfinite(s) || s <= MIN_SCALE || s > MAX_SCALE) return;
            int ms = Math.max(MIN_MS, Math.min(MAX_MS, payload.durationMs()));
            long now = System.currentTimeMillis();
            ACTIVE.put(payload.entityId(), new Entry(s, now + ms));
            if (ACTIVE.size() > 64) prune(now);
        } catch (Throwable ignored) {
        }
    }

    /** 이 엔티티의 현재 회피 루트 모션 배율 — 없거나 만료면 1.0. */
    public static double scaleFor(int entityId) {
        try {
            Entry e = ACTIVE.get(entityId);
            if (e == null) return 1.0D;
            if (e.expireAt < System.currentTimeMillis()) {
                ACTIVE.remove(entityId, e);
                return 1.0D;
            }
            return e.scale;
        } catch (Throwable ignored) {
            return 1.0D;
        }
    }

    /** 테스트/정리용 — 모든 배율 제거. */
    public static void clear() {
        ACTIVE.clear();
    }

    private static void prune(long now) {
        Iterator<Map.Entry<Integer, Entry>> it = ACTIVE.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<Integer, Entry> en = it.next();
            if (en.getValue() == null || en.getValue().expireAt < now) it.remove();
        }
    }
}
