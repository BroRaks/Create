package com.raks.mobs.network;

import com.raks.mobs.RaksMobs;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/**
 * 🌸 공허의 꽃 전용 모션 VB-3「포자 난사 반동」 발사 방향 동기화 — raks_mobs:void_blossom_motion (S2C · 2026-12-31).
 *
 *  · GeckoLib 엔티티 이벤트(byte 90/91/92)는 클립 이름만 전달하므로, 발사 틱마다 꽃머리(Flower)를
 *    어느 방향(yaw·pitch)으로 스냅할지 타깃 좌표가 클라에 없다.
 *  · 서버 KubeJS(VoidBlossomMotionBridge.aim)가 발사 틱마다 이 소형 페이로드를 보스 주변 플레이어에게 보내고,
 *    클라 VoidBlossomMotionClient 가 VoidBlossomCodeAnimations.animate TAIL 에서 Flower 회전을 보간 적용한다.
 *
 *  · entityId  = 보스 엔티티 id
 *  · motionId  = 0(개화 충전 90) · 1(꽃잎 앞강타 91) · 2(포자 난사 반동 92)
 *  · fireTick  = 모션 시작 기준 상대 틱(예: VB-3 발사 20/32/44/56)
 *  · yawDeg/pitchDeg = 꽃머리가 향할 월드 yaw(MC 도) · pitch(도, +아래)
 */
public record VoidBlossomMotionPayload(int entityId, int motionId, int fireTick, float yawDeg, float pitchDeg)
        implements CustomPacketPayload {

    public static final CustomPacketPayload.Type<VoidBlossomMotionPayload> TYPE =
            new CustomPacketPayload.Type<>(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "void_blossom_motion"));

    public static final StreamCodec<RegistryFriendlyByteBuf, VoidBlossomMotionPayload> STREAM_CODEC = StreamCodec.of(
            VoidBlossomMotionPayload::encode, VoidBlossomMotionPayload::decode);

    private static void encode(RegistryFriendlyByteBuf buf, VoidBlossomMotionPayload p) {
        buf.writeInt(p.entityId);
        buf.writeInt(p.motionId);
        buf.writeInt(p.fireTick);
        buf.writeFloat(p.yawDeg);
        buf.writeFloat(p.pitchDeg);
    }

    private static VoidBlossomMotionPayload decode(RegistryFriendlyByteBuf buf) {
        return new VoidBlossomMotionPayload(buf.readInt(), buf.readInt(), buf.readInt(), buf.readFloat(), buf.readFloat());
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}
