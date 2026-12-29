package com.raks.mobs.network;

import com.raks.mobs.RaksMobs;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/**
 * ⚔️ 공허의 꽃 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 S2C 동기화 패킷 — raks_mobs:void_blade_line.
 *
 *   전용 서버에서 BOMD BladeAction 의 실제 ±20° 라인을 후킹한 VoidBlossomBladeActionMixin 이
 *   보스 주변 플레이어들에게 브로드캐스트한다 → 각 클라이언트가 RaksFx.vbLine(예고) + 도달 시각 RaksFx.vbTrail(관통 궤적)을 띄운다.
 *   (RaksFx 는 클라이언트가 가진 자기 렌더 목록이라, 서버에서 직접 부르면 화면에 보이지 않는다.)
 *
 *   · cx, y, z = 라인 중심(바닥 높이 y) · halfW = 반폭(1.5) · halfLen = 반길이(8.0) · dirRad = 밴드 방향
 *   · durMs = 예고 지속(도달 시간) · trailMs = 관통 궤적 지속(220ms) · trailDelayMs = 궤적 시작 지연(= durMs)
 */
public record VoidBladeLinePayload(double cx, double y, double cz, double halfW, double halfLen,
                                   double dirRad, double durMs, double trailMs) implements CustomPacketPayload {

    public static final CustomPacketPayload.Type<VoidBladeLinePayload> TYPE =
            new CustomPacketPayload.Type<>(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "void_blade_line"));

    public static final StreamCodec<RegistryFriendlyByteBuf, VoidBladeLinePayload> STREAM_CODEC = StreamCodec.of(
            VoidBladeLinePayload::encode, VoidBladeLinePayload::decode);

    private static void encode(RegistryFriendlyByteBuf buf, VoidBladeLinePayload p) {
        buf.writeDouble(p.cx);
        buf.writeDouble(p.y);
        buf.writeDouble(p.cz);
        buf.writeDouble(p.halfW);
        buf.writeDouble(p.halfLen);
        buf.writeDouble(p.dirRad);
        buf.writeDouble(p.durMs);
        buf.writeDouble(p.trailMs);
    }

    private static VoidBladeLinePayload decode(RegistryFriendlyByteBuf buf) {
        return new VoidBladeLinePayload(buf.readDouble(), buf.readDouble(), buf.readDouble(), buf.readDouble(),
                buf.readDouble(), buf.readDouble(), buf.readDouble(), buf.readDouble());
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}
