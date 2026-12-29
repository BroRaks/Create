package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fish.Fish3DRenderer;
import com.raks.mobs.client.fish.RenderEntityTracker;
import net.minecraft.world.entity.player.Player;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.layers.ItemInHandLayer;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ItemInHandLayer.renderArmWithItem HEAD — 🐟 kubejs:fish_* 물고기 22종을 바닐라 2D 아이콘 대신
 * cm 비례 3D 물고기(또는 양손 번쩍 자랑 중 숨김)로 그린다.
 * (2026-12-25: 자체 무기 자세·납도·쌍단검 보조손 렌더(CombatRenderHelper)는 제거 — 3D 무기는 모드 기본 렌더 경로를 쓴다.)
 */
@Mixin(ItemInHandLayer.class)
public abstract class ItemInHandLayerMixin {
    @Shadow
    @Final
    private ItemInHandRenderer itemInHandRenderer;

    @Inject(method = "renderArmWithItem(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemDisplayContext;Lnet/minecraft/world/entity/HumanoidArm;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("HEAD"), cancellable = true)
    private void raks_mobs$fishHeldItem(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx,
                                        HumanoidArm arm, PoseStack pose, MultiBufferSource buffer, int light,
                                        CallbackInfo ci) {
        boolean pushed = false;
        try {
            if (entity instanceof Player p) { RenderEntityTracker.push(p); pushed = true; }
            boolean fishHandled = Fish3DRenderer.overrideHeldItem((ItemInHandLayer<?, ?>) (Object) this,
                    entity, stack, ctx, arm, pose, buffer, light);
            if (fishHandled) {
                if (pushed) RenderEntityTracker.pop();
                pushed = false;
                ci.cancel();
            }
        } catch (Throwable ignored) {}
        // fishHandled=false 로 정상 진행하면 RETURN 인젝트가 pop 한다(취소된 경로는 위에서 이미 pop).
    }

    @Inject(method = "renderArmWithItem(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemDisplayContext;Lnet/minecraft/world/entity/HumanoidArm;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("RETURN"))
    private void raks_mobs$popHeldItemEntity(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx,
                                             HumanoidArm arm, PoseStack pose, MultiBufferSource buffer, int light,
                                             CallbackInfo ci) {
        try {
            if (entity instanceof Player) RenderEntityTracker.pop();
        } catch (Throwable ignored) {}
    }
}
