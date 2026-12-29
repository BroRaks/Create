package com.raks.mobs.mixin;

import com.raks.mobs.client.fx.VoidBlossomFxHook;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🌸 공허의 꽃(BOMD Void Blossom) 바닥 `+` 십자가 인디케이터 패킷 취소 + S2-C 사각 장판 1:1 치환 (클라이언트).
 *
 *  · BOMD 서버는 가시·가시 파동·포자 폭발 예고를 바닥 `+` 십자가 파티클 패킷
 *    (ClientboundLevelParticlesPacket — bosses_of_mass_destruction:void_blossom_spike_indicator /
 *     void_blossom_spike_wave_indicator / spore_indicator)으로 브로드캐스트한다.
 *  · 이 패킷을 HEAD 에서 가로채 VoidBlossomFxHook 이 그 정확한 (x, y, z) 에 S2-C「코어 플라즈마」 사각 장판을 띄우고
 *    원본 패킷은 취소 → 보라/초록 `+` 십자가는 보이지 않는다. (다른 파티클은 그대로 통과 — 100% 바닐라 경로)
 *  · 바닐라 클래스 믹스인(공허의 꽃 모드 미설치여도 이 훅은 무해 — 파티클 id 불일치 시 false).
 */
@Mixin(ClientPacketListener.class)
public abstract class VoidBlossomIndicatorMixin {

    @Inject(method = "handleParticleEvent(Lnet/minecraft/network/protocol/game/ClientboundLevelParticlesPacket;)V",
            at = @At("HEAD"), cancellable = true)
    private void raks_mobs$voidBlossomIndicator(ClientboundLevelParticlesPacket packet, CallbackInfo ci) {
        try {
            if (VoidBlossomFxHook.onIndicatorPacket(packet)) ci.cancel();
        } catch (Throwable ignored) {}
    }
}
