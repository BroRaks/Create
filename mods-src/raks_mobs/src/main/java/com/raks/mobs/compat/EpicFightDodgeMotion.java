package com.raks.mobs.compat;

import com.raks.mobs.network.DodgeMotionPayload;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.network.PacketDistributor;

import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 🤸 Epic Fight 정식 회피기(DodgeSkill epicfight:roll · epicfight:step) 루트 모션 배율 — 서버 브로드캐스트 + 클라이언트 보관소 (2027-01-02).
 *
 *  · 2027-01-02 형락님 "너왜 Epic Fight 에있는 구르기 안쓰고 직접만들어쓰냐?" → 구르기·스텝은 Epic Fight 정식
 *    DodgeSkill(epicfight:roll · epicfight:step)이 그대로 실행한다. KubeJS 는 EF CAST_SKILL 훅
 *    (RpgSkill_Server_v1.js onEfDodgeCast)에서 마나·쿨타임·무적 프레임과 함께 Lv.1~5 성장 거리 배율만 얹는다.
 *  · 서버 KubeJS 가 {@link #broadcastScale(ServerPlayer, double, int)} 를 부르면 raks_mobs:dodge_motion 페이로드가
 *    추적 중인 플레이어 + 본인에게 가고, 클라 핸들러(RaksMobs.registerPayloads)가 {@link #applyOnClient(DodgeMotionPayload)} 로 넣는다.
 *  · EpicFightAttackNoMoveMixin → EpicFightAttackNoMove.adjustCoord → {@link #scaleFor(int)} 가
 *    DodgeAnimation 의 getCoordVector 반환 좌표 수평(x, z)에만 곱한다(y 는 그대로, EF 원본 getCoordVector 는 y=0).
 *    → 이동 방향·곡선·충돌 판정(LivingEntity.move)은 EF 원본 그대로 두고 최종 수평 거리만 스킬 성장표에 맞춘다.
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

    /**
     * 서버 → 추적 중인 모든 플레이어 + 본인에게 회피 루트 모션 배율을 보낸다 (KubeJS onEfDodgeCast 가 호출).
     * EF 가 회피 애니메이션(SPAnimatorControl)을 보내기 직전에 호출되므로 클라는 애니메이션이 시작되기 전에 배율을 받는다.
     */
    public static boolean broadcastScale(ServerPlayer player, double scale, int durationMs) {
        try {
            if (player == null) return false;
            if (Double.isNaN(scale) || Double.isInfinite(scale) || scale <= 0.0D) return false;
            int ms = Math.max(MIN_MS, Math.min(MAX_MS, durationMs));
            PacketDistributor.sendToPlayersTrackingEntityAndSelf(player,
                    new DodgeMotionPayload(player.getId(), (float) scale, ms));
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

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
