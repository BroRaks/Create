package com.raks.mobs.compat;

import com.raks.mobs.network.VoidBlossomMotionPayload;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.neoforged.neoforge.network.PacketDistributor;

/**
 * 🌸 공허의 꽃(BOMD Void Blossom) 전용 모션 서버 브리지 — KubeJS 서버 스크립트용 (2026-12-31).
 *
 *  · play(boss, eventId) — Level.broadcastEntityEvent(boss, (byte) eventId)
 *      90 = raks_bloom_coil  (VB-1 공허의 개화 충전 · 180틱)
 *      91 = raks_petal_slam  (VB-2 꽃잎 앞강타 · 64틱)
 *      92 = raks_spore_recoil(VB-3 포자 난사 반동 · 80틱)
 *      6  = 원작 stopAttackByte → AnimationHolder 가 idle 로 복귀
 *    → BOMD 고유 엔티티 이벤트라 원작 공격(4·5·7·8·9·10·3)과 충돌 0. 클라 VoidBlossomAnimHolderMixin 이 90~92 를 새 클립으로 매핑.
 *  · aim(boss, motionId, fireTick, yawDeg, pitchDeg) — VB-3 발사 방향 S2C (보스 주변 64블록 플레이어).
 *  · 공허의 꽃이 아닌 개체·클래스 미설치 시 false/no-op — 절대 예외를 던지지 않는다.
 *  · 생활 월드 격리: 호출자가 넘긴 rrpg_boss_void 개체에만 동작한다.
 */
public final class VoidBlossomMotionBridge {
    private VoidBlossomMotionBridge() {}

    public static final int EVENT_BLOOM_COIL = 90;
    public static final int EVENT_PETAL_SLAM = 91;
    public static final int EVENT_SPORE_RECOIL = 92;
    public static final int EVENT_STOP = 6;

    /** 전용 모션 엔티티 이벤트 브로드캐스트. */
    public static boolean play(Entity boss, int eventId) {
        if (boss == null) return false;
        if (eventId != EVENT_BLOOM_COIL && eventId != EVENT_PETAL_SLAM && eventId != EVENT_SPORE_RECOIL && eventId != EVENT_STOP) return false;
        try {
            if (boss.level() == null || boss.level().isClientSide) return false;
            boss.level().broadcastEntityEvent(boss, (byte) eventId);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** 원작 stopAttackByte(6) — idle 복귀. */
    public static boolean stop(Entity boss) {
        return play(boss, EVENT_STOP);
    }

    /** VB-3 발사 방향 동기화(발사 틱마다). 서버에서만. */
    public static boolean aim(Entity boss, int motionId, int fireTick, float yawDeg, float pitchDeg) {
        if (boss == null) return false;
        try {
            if (!(boss.level() instanceof ServerLevel sl)) return false;
            PacketDistributor.sendToPlayersNear(sl, null, boss.getX(), boss.getY() + 4.0, boss.getZ(), 64.0,
                    new VoidBlossomMotionPayload(boss.getId(), motionId, fireTick, yawDeg, pitchDeg));
            return true;
        } catch (Throwable t) {
            return false;
        }
    }
}
