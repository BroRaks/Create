package com.raks.mobs.mixin;

import com.raks.mobs.client.fish.FishingRodTipPos;
import net.minecraft.client.renderer.entity.FishingHookRenderer;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 🎣 FishingHookRenderer.getPlayerHandPos RETURN (2026-12-28) — 1인칭 커스텀 낚싯대(kubejs:rod_*)를
 * 들고 있을 때 낚싯줄 시작점을 모델 팁의 실제 월드 좌표로 바꾼다 (FishingRodTipPos 계산).
 *
 *   · 1.21.1 Mojang 매핑: private Vec3 getPlayerHandPos(Player, float, float)
 *   · 조건이 안 맞거나 계산 실패(예외) 시 cir 을 건드리지 않아 바닐라 계산값이 그대로 쓰인다.
 */
@Mixin(FishingHookRenderer.class)
public abstract class FishingHookRendererMixin {

    @Inject(method = "getPlayerHandPos(Lnet/minecraft/world/entity/player/Player;FF)Lnet/minecraft/world/phys/Vec3;",
            at = @At("RETURN"), cancellable = true)
    private void raks_mobs$rodTipStart(Player player, float partialTicks, float pitch, CallbackInfoReturnable<Vec3> cir) {
        try {
            Vec3 tip = FishingRodTipPos.firstPersonTipOrNull(player, partialTicks);
            if (tip != null) cir.setReturnValue(tip);
        } catch (Throwable ignored) {}
    }
}
