package com.raks.mobs.mixin;

import com.raks.mobs.combat.RrpgGrassPass;
import net.minecraft.client.renderer.GameRenderer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.HitResult;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * RRPG 차원 풀떼기 통과 공격 — GameRenderer.pick(Entity, double, double, float) RETURN 보정.
 *  · 픽 결과가 비고형 식생 블록이면 뒤의 몹으로 바꾸거나 MISS 로 만든다(RrpgGrassPass).
 *  · 생활 월드·비식생 블록은 원래 픽 그대로 100% 바닐라.
 */
@Mixin(GameRenderer.class)
public abstract class GameRendererMixin {
    @Inject(method = "pick(Lnet/minecraft/world/entity/Entity;DDF)Lnet/minecraft/world/phys/HitResult;",
            at = @At("RETURN"), cancellable = true)
    private void raks_mobs$grassPassThrough(Entity entity, double blockReach, double entityReach, float partialTicks,
                                             CallbackInfoReturnable<HitResult> cir) {
        try {
            HitResult res = cir.getReturnValue();
            HitResult fixed = RrpgGrassPass.adjustPick(entity, blockReach, entityReach, partialTicks, res);
            if (fixed != res) cir.setReturnValue(fixed);
        } catch (Throwable ignored) {}
    }
}
