package com.raks.mobs.network;

import com.raks.mobs.RaksMobs;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/**
 * 🐟 물고기 양손 번쩍 자랑(show_off · 6초) S2C 동기화 패킷 — raks_mobs:fish_showoff.
 *
 *   서버 FishShowHandler 가 우클릭 시작/취소·만료를 판정해 추적 중인 플레이어(본인 포함)에게 보낸다.
 *   ticksLeft = 0 이면 자랑 종료. 클라는 이 값으로 3인칭 양팔 번쩍 포즈·머리 위 물고기·1인칭 트로피 뷰를 그린다.
 */
public record FishShowPayload(int entityId, String base, float sizeCm, float weightKg, int tier, int ticksLeft)
        implements CustomPacketPayload {

    public static final CustomPacketPayload.Type<FishShowPayload> TYPE =
            new CustomPacketPayload.Type<>(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "fish_showoff"));

    public static final StreamCodec<RegistryFriendlyByteBuf, FishShowPayload> STREAM_CODEC = StreamCodec.of(
            FishShowPayload::encode, FishShowPayload::decode);

    private static void encode(RegistryFriendlyByteBuf buf, FishShowPayload p) {
        buf.writeVarInt(p.entityId);
        buf.writeUtf(p.base == null ? "" : p.base, 64);
        buf.writeFloat(p.sizeCm);
        buf.writeFloat(p.weightKg);
        buf.writeVarInt(p.tier);
        buf.writeVarInt(p.ticksLeft);
    }

    private static FishShowPayload decode(RegistryFriendlyByteBuf buf) {
        return new FishShowPayload(buf.readVarInt(), buf.readUtf(64), buf.readFloat(), buf.readFloat(),
                buf.readVarInt(), buf.readVarInt());
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}
