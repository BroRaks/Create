package com.raks.mobs.client.fx;

import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.particles.ParticleType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.resources.ResourceLocation;

/**
 * 🌸 공허의 꽃(Void Blossom · Bosses of Mass Destruction 1.3.3) 바닥 인디케이터 1:1 → S2-C「코어 플라즈마」 사각 장판·충격파 치환.
 *
 *  BOMD 원본은 서버에서 가시/파동/포자 폭발 예고를 바닥 `+` 십자가 파티클로 브로드캐스트한다:
 *    · {@code SpikeAction.placeSpikes} → {@code Spikes.placeRift(BlockPos up)}:
 *        파티클 {@code bosses_of_mass_destruction:void_blossom_spike_indicator} 를 up.x+0.5 · up.y+0.1 · up.z+0.5 에 송신
 *        (riftTime 20틱 = 1,000ms 뒤 그 칸 damage AABB + SpikeS2CPacket → 실제 가시 생성)
 *    · {@code SpikeWaveAction.placeRifts} → 같은 {@code Spikes.placeRift}: 파티클
 *        {@code void_blossom_spike_wave_indicator} · riftTime 30틱 = 1,500ms (반경 7/14/21 링 블록 전부)
 *    · {@code SporeBallProjectile.doExplosion} → {@code RiftBurst.placeRift(BlockPos up)}: 파티클
 *        {@code bosses_of_mass_destruction:spore_indicator} · riftTime 30틱 = 1,500ms (반경 7 원형 블록 전부)
 *  (전부 decompile 로 확인 — 세 파티클 타입은 공허의 꽃 전용이다.)
 *
 *  → 클라이언트 패킷 단계(VoidBlossomIndicatorMixin)에서 이 세 인디케이터 패킷을 취소해 원본 `+` 십자가를 숨기고,
 *    패킷에 실린 정확한 (x, y, z) = 인디케이터 블록 좌표 그대로 S2-C 사각 장판(SHAPE_VB_CIRCLE · 반폭 0.5 = 가시 판정 1×1 블록)을
 *    같은 높이(y+0.10)에 1:1 로 띄운다. 착탄 사각 충격파(SHAPE_VB_IMPACT)는
 *      · 가시·파동: 실제 가시 생성 패킷(SpikeS2CPacket → VoidBlossomClientSpikeHandler.addSpike, VoidBlossomClientSpikeHandlerMixin)
 *      · 포자 폭발: RiftBurst riftTime(1,500ms) 지연으로
 *    같은 좌표에 맞춰 띄운다. 빛기둥(SHAPE_VB_BEAM)은 그리지 않는다.
 *
 *  좌표 높이: RaksFx 바닥 쿼드는 f.y + 0.10 에 그려진다. BOMD 인디케이터 y 는 up.y + 0.1 이므로
 *  f.y = floor(packet.y) = up.y 를 넘기면 원본 파티클과 정확히 같은 높이(바닥 윗면 + 0.1)에 깔린다.
 *
 *  클라이언트 전용 · 실패해도 예외를 밖으로 던지지 않는다(원본 동작 보호).
 */
public final class VoidBlossomFxHook {
    private VoidBlossomFxHook() {}

    private static final String NS = "bosses_of_mass_destruction";
    private static final String ID_SPIKE = NS + ":void_blossom_spike_indicator";
    private static final String ID_WAVE = NS + ":void_blossom_spike_wave_indicator";
    private static final String ID_SPORE = NS + ":spore_indicator";

    /** BOMD 1.3.3 원본 수치 — SpikeAction Spikes(riftTime 20틱) */
    private static final double SPIKE_FUSE_MS = 20 * 50.0;
    /** SpikeWaveAction Spikes(riftTime 30틱) */
    private static final double WAVE_FUSE_MS = 30 * 50.0;
    /** SporeBallProjectile RiftBurst(riftTime 30틱) */
    private static final double SPORE_FUSE_MS = 30 * 50.0;

    /** 사각 타일 반폭(블록) — BOMD 가시 피해 AABB 와 같은 1×1 블록. 원본 + 십자가 파티클(최대 1.0 블록)과 같은 발자국. */
    private static final double TILE_HALF = 0.5;
    /** 착탄 충격파 반폭 — 기존 fxVbImpact 관례(half + 0.6). */
    private static final double IMPACT_RADIUS = TILE_HALF + 0.6;
    private static final double IMPACT_MS = 520.0;

    /**
     * 파티클 패킷 처리(VoidBlossomIndicatorMixin → ClientPacketListener.handleParticleEvent HEAD).
     * 공허의 꽃 바닥 인디케이터 패킷이면 원본 `+` 파티클을 취소하고 그 좌표에 S2-C 장판을 띄운다. true = 패킷 취소.
     */
    public static boolean onIndicatorPacket(ClientboundLevelParticlesPacket packet) {
        if (packet == null) return false;
        try {
            String id = particleId(packet.getParticle());
            if (id == null) return false;
            return applyIndicator(id, packet.getX(), packet.getY(), packet.getZ());
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 공허의 꽃 인디케이터 id + 브로드캐스트된 정확한 좌표 → S2-C 사각 장판(+ 포자 폭발은 riftTime 뒤 충격파).
     * true = 공허의 꽃 인디케이터(원본 + 십자 파티클 숨김 대상).
     */
    public static boolean applyIndicator(String id, double x, double y, double z) {
        try {
            if (id == null) return false;
            double fuse;
            boolean delayedImpact;
            if (ID_SPIKE.equals(id)) {
                fuse = SPIKE_FUSE_MS;
                delayedImpact = false;      // 착탄은 실제 가시 생성(SpikeS2CPacket → addSpike)에서
            } else if (ID_WAVE.equals(id)) {
                fuse = WAVE_FUSE_MS;
                delayedImpact = false;
            } else if (ID_SPORE.equals(id)) {
                fuse = SPORE_FUSE_MS;
                delayedImpact = true;       // 포자 폭발은 SpikeS2CPacket 이 없고 RiftBurst 가 riftTime 뒤 기둥 파티클을 띄운다
            } else {
                return false;
            }
            if (!Double.isFinite(x) || !Double.isFinite(y) || !Double.isFinite(z)) return true; // 좌표 불량 — 원본 +만 숨김
            double fy = Math.floor(y);      // up 블록 y (파티클 y = up.y + 0.1)
            RaksFx.vbCircle(x, fy, z, TILE_HALF, fuse, 0.0);
            if (delayedImpact) RaksFx.vbImpact(x, fy, z, IMPACT_RADIUS, IMPACT_MS, fuse);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 실제 가시 생성 좌표(SpikeS2CPacket → VoidBlossomClientSpikeHandler.addSpike(BlockPos groundPos)) 순간 착탄 충격파.
     * 패킷의 BlockPos 는 인디케이터가 떴던 up 블록의 '바닥'(groundPos = up.below()) 이므로 높이는 groundPos.y + 1.
     */
    public static void onSpikeBurst(BlockPos groundPos) {
        if (groundPos == null) return;
        try {
            RaksFx.vbImpact(groundPos.getX() + 0.5, groundPos.getY() + 1.0, groundPos.getZ() + 0.5,
                    IMPACT_RADIUS, IMPACT_MS, 0.0);
        } catch (Throwable ignored) {}
    }

    /** ParticleOptions → 레지스트리 id 문자열 (예: bosses_of_mass_destruction:void_blossom_spike_indicator). */
    public static String particleId(ParticleOptions opts) {
        if (opts == null) return null;
        try {
            ParticleType<?> type = opts.getType();
            if (type == null) return null;
            ResourceLocation rl = BuiltInRegistries.PARTICLE_TYPE.getKey(type);
            return rl == null ? null : rl.toString();
        } catch (Throwable t) {
            return null;
        }
    }
}
