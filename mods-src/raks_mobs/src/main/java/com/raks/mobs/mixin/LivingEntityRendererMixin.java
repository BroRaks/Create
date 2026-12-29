package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fish.RenderEntityTracker;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🎣 PlayerRenderer(LivingEntityRenderer.render) 최상위에서 '지금 그리는 플레이어'를 RenderEntityTracker 에 push/pop.
 *    그림자 패스(Iris ShadowRenderer.renderPlayerEntity)도 이 경로로 들어오므로, 캡처 쪽에서
 *    메인 카메라 상대 좌표인지 검증해 걸러낸다.
 */
@Mixin(LivingEntityRenderer.class)
public abstract class LivingEntityRendererMixin {

    private static final String RENDER =
            "render(Lnet/minecraft/world/entity/LivingEntity;FFLcom/mojang/blaze3d/vertex/PoseStack;"
            + "Lnet/minecraft/client/renderer/MultiBufferSource;I)V";

    @Inject(method = RENDER, at = @At("HEAD"))
    private void raks_mobs$pushLivingEntity(LivingEntity entity, float yaw, float partial, PoseStack pose,
                                           MultiBufferSource buffer, int light, CallbackInfo ci) {
        try {
            if (entity instanceof Player player) RenderEntityTracker.push(player, partial);
        } catch (Throwable ignored) {}
    }

    @Inject(method = RENDER, at = @At("RETURN"))
    private void raks_mobs$popLivingEntity(LivingEntity entity, float yaw, float partial, PoseStack pose,
                                          MultiBufferSource buffer, int light, CallbackInfo ci) {
        try {
            if (entity instanceof Player) RenderEntityTracker.pop();
        } catch (Throwable ignored) {}
    }
}
