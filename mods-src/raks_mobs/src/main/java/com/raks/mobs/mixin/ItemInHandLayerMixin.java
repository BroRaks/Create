package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.combat.CombatRenderHelper;
import com.raks.mobs.client.fish.Fish3DRenderer;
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
 * ItemInHandLayer.renderArmWithItem HEAD — RRPG 차원 플레이어가 무기를 들었을 때
 * 손에 든 무기의 크기·각도를 무기 유형별로 바꾸고(양손 대검 확대 등), 비전투 납도 중에는
 * 손에서 숨긴다(등 렌더는 RenderLivingEvent.Post). 생활 월드·비무기는 바닐라 그대로.
 */
@Mixin(ItemInHandLayer.class)
public abstract class ItemInHandLayerMixin {
    @Shadow
    @Final
    private ItemInHandRenderer itemInHandRenderer;

    @Inject(method = "renderArmWithItem(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemDisplayContext;Lnet/minecraft/world/entity/HumanoidArm;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("HEAD"), cancellable = true)
    private void raks_mobs$combatHandItem(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx,
                                          HumanoidArm arm, PoseStack pose, MultiBufferSource buffer, int light,
                                          CallbackInfo ci) {
        try {
            // 🐟 kubejs:fish_* — 바닐라 2D 아이콘 대신 cm 비례 3D 물고기(또는 자랑 중 숨김)
            boolean fishHandled = Fish3DRenderer.overrideHeldItem((ItemInHandLayer<?, ?>) (Object) this,
                    entity, stack, ctx, arm, pose, buffer, light);
            if (fishHandled) {
                ci.cancel();
                return;
            }
        } catch (Throwable ignored) {}
        try {
            boolean handled = CombatRenderHelper.overrideHeldItem((ItemInHandLayer<?, ?>) (Object) this,
                    entity, stack, ctx, arm, pose, buffer, light, this.itemInHandRenderer);
            if (handled) ci.cancel();
        } catch (Throwable ignored) {}
    }

    /** 쌍단검(crescent_twin_daggers) — 오프핸드가 비어 있으면 반대 손에도 같은 단검을 그린다. */
    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;ILnet/minecraft/world/entity/LivingEntity;FFFFFF)V",
            at = @At("TAIL"))
    private void raks_mobs$dualWieldPair(PoseStack pose, MultiBufferSource buffer, int light, LivingEntity entity,
                                         float limbSwing, float limbSwingAmount, float partialTick, float ageInTicks,
                                         float netHeadYaw, float headPitch, CallbackInfo ci) {
        try {
            CombatRenderHelper.renderOffhandPair((ItemInHandLayer<?, ?>) (Object) this, entity, pose, buffer, light, this.itemInHandRenderer);
        } catch (Throwable ignored) {}
    }
}
