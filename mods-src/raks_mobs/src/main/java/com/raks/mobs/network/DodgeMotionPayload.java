package com.raks.mobs.network;

import com.raks.mobs.RaksMobs;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

/**
 * 🤸 Epic Fight 회피기(구르기·스텝) 루트 모션 배율 동기화 — raks_mobs:dodge_motion (S2C · 2027-01-02).
 *
 *  · Epic Fight 21.18.0 의 DodgeAnimation(roll_forward/backward · step_forward/backward)은
 *    ActionAnimation.getCoordVector → LivingEntity.move(SELF, rootCoord) 로 애니메이션 원본 거리만큼
 *    플레이어를 직접 민다(roll_forward ≈ 3.52칸 · step_forward ≈ 1.34칸).
 *  · 우리 구르기/스텝 스킬은 Lv.1~5 성장 거리(구르기 2.4~4.0칸 · 스텝 1.2~2.0칸)를 지켜야 하므로,
 *    서버 KubeJS(RpgSkill_Server_v1.js onEfDodgeCast → EpicFightDodgeMotion.broadcastScale)가
 *    「목표 거리 ÷ EF 원본 거리」 배율을 이 페이로드로 추적 중인 모든 플레이어 + 본인에게 보낸다.
 *  · 클라(EpicFightDodgeMotion)는 entityId 별 배율을 만료 시각까지 보관하고,
 *    EpicFightAttackNoMoveMixin 이 ActionAnimation.getCoordVector RETURN 에서 수평(x, z)만 배율 적용한다.
 *  · durationMs = 만료까지의 시간(ms). 회피 애니메이션(최대 0.633초)보다 넉넉하게 보낸다.
 */
public record DodgeMotionPayload(int entityId, float scale, int durationMs) implements CustomPacketPayload {

    public static final CustomPacketPayload.Type<DodgeMotionPayload> TYPE =
            new CustomPacketPayload.Type<>(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "dodge_motion"));

    public static final StreamCodec<RegistryFriendlyByteBuf, DodgeMotionPayload> STREAM_CODEC = StreamCodec.of(
            DodgeMotionPayload::encode, DodgeMotionPayload::decode);

    private static void encode(RegistryFriendlyByteBuf buf, DodgeMotionPayload p) {
        buf.writeInt(p.entityId);
        buf.writeFloat(p.scale);
        buf.writeInt(p.durationMs);
    }

    private static DodgeMotionPayload decode(RegistryFriendlyByteBuf buf) {
        return new DodgeMotionPayload(buf.readInt(), buf.readFloat(), buf.readInt());
    }

    @Override
    public Type<? extends CustomPacketPayload> type() {
        return TYPE;
    }
}
