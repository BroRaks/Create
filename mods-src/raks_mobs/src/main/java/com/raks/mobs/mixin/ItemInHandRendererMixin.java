package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fish.RenderEntityTracker;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🎣 1인칭 손(ItemInHandRenderer.renderArmWithItem → renderItem)과 3인칭 손(ItemInHandLayer → renderItem)이
 *    모두 거치는 ItemInHandRenderer.renderItem 진입점에서 '지금 그리는 플레이어'를 RenderEntityTracker 에 push/pop 한다.
 *    (2026-12-29 낚싯줄 하늘 솟구침/주변 유저 줄 오염 수정 — 캡처가 어느 플레이어 것이고 어느 렌더 패스인지 확정)
 */
@Mixin(ItemInHandRenderer.class)
public abstract class ItemInHandRendererMixin {

    private static final String RENDER_ITEM =
            "renderItem(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;"
            + "Lnet/minecraft/world/item/ItemDisplayContext;ZLcom/mojang/blaze3d/vertex/PoseStack;"
            + "Lnet/minecraft/client/renderer/MultiBufferSource;I)V";

    @Inject(method = RENDER_ITEM, at = @At("HEAD"))
    private void raks_mobs$pushRenderItemEntity(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx,
                                               boolean leftHand, PoseStack pose, MultiBufferSource buffer, int light,
                                               CallbackInfo ci) {
        try {
            if (entity instanceof Player player) RenderEntityTracker.push(player);
        } catch (Throwable ignored) {}
    }

    @Inject(method = RENDER_ITEM, at = @At("RETURN"))
    private void raks_mobs$popRenderItemEntity(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx,
                                              boolean leftHand, PoseStack pose, MultiBufferSource buffer, int light,
                                              CallbackInfo ci) {
        try {
            if (entity instanceof Player) RenderEntityTracker.pop();
        } catch (Throwable ignored) {}
    }
}
