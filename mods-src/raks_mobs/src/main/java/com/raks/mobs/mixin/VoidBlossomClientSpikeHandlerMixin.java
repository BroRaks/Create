package com.raks.mobs.mixin;

import com.raks.mobs.client.fx.VoidBlossomFxHook;
import net.minecraft.core.BlockPos;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🌸 공허의 꽃(BOMD Void Blossom) 실제 가시 생성 좌표 → S2-C 착탄 사각 충격파 1:1 (클라이언트).
 *
 *  · BOMD 서버는 가시·가시 파동이 실제로 솟는 순간 SpikeS2CPacket 으로 실제 가시 생성 좌표 목록을 보내고,
 *    클라이언트 SpikeS2CPacket.handle → VoidBlossomClientSpikeHandler.addSpike(BlockPos) 가 좌표별로 호출된다.
 *  · 그 좌표(인디케이터가 떴던 칸의 바닥 BlockPos)에 S2-C 착탄 사각 충격파(SHAPE_VB_IMPACT)를 띄운다.
 *    VoidBlossomIndicatorMixin 이 시작한 사각 장판과 같은 (x, z) · 같은 높이(바닥 윗면 + 0.1) — 빛기둥 없음.
 *  · 대상 클래스는 BOMD 1.3.3 클라이언트 핸들러 — 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0).
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomClientSpikeHandler")
public abstract class VoidBlossomClientSpikeHandlerMixin {

    @Inject(method = "addSpike(Lnet/minecraft/core/BlockPos;)V", at = @At("HEAD"), remap = false)
    private void raks_mobs$voidBlossomSpikeBurst(BlockPos pos, CallbackInfo ci) {
        try {
            VoidBlossomFxHook.onSpikeBurst(pos);
        } catch (Throwable ignored) {}
    }
}
