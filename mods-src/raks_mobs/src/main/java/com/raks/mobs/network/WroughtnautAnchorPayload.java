package com.raks.mobs.network;

import com.raks.mobs.RaksMobs;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/**
 * ⚔️ 강철 기사 KN-2 도약 내려찍기 — 잠금 앵커(3×3 중심) S2C 동기화 패킷 · raks_mobs:wroughtnaut_anchor (2027-01-01).
 *
 *  · KN-2 발동 순간 서버가 확정한 단일 불변 앵커(anchorX/anchorY/anchorZ · 아레나 경계 클램프)를
 *    아레나 전역(반경 128블록) 플레이어에게 보낸다. 클라 WroughtnautFxHook 은 이 값으로 3×3 예고/착탄 장판을 그려
 *    다인전에서도 서버 착탄 판정(3×3)과 정확히 같은 칸에 표시한다(기존 '가장 가까운 플레이어' 추측 제거).
 *
 *  · entityId = 보스 엔티티 id · motionId = 전용 모션 id(1 = KN-2 도약 내려찍기)
 *  · anchorX/anchorY/anchorZ = 잠금 앵커(셀 중심 x/z · 바닥 기준 y)
 */
public record WroughtnautAnchorPayload(int entityId, int motionId, double anchorX, double anchorY, double anchorZ)
        implements CustomPacketPayload {

    public static final CustomPacketPayload.Type<WroughtnautAnchorPayload> TYPE =
            new CustomPacketPayload.Type<>(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "wroughtnaut_anchor"));

    public static final StreamCodec<RegistryFriendlyByteBuf, WroughtnautAnchorPayload> STREAM_CODEC = StreamCodec.of(
            WroughtnautAnchorPayload::encode, WroughtnautAnchorPayload::decode);

    private static void encode(RegistryFriendlyByteBuf buf, WroughtnautAnchorPayload p) {
        buf.writeInt(p.entityId);
        buf.writeInt(p.motionId);
        buf.writeDouble(p.anchorX);
        buf.writeDouble(p.anchorY);
        buf.writeDouble(p.anchorZ);
    }

    private static WroughtnautAnchorPayload decode(RegistryFriendlyByteBuf buf) {
        return new WroughtnautAnchorPayload(buf.readInt(), buf.readInt(), buf.readDouble(), buf.readDouble(), buf.readDouble());
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}
