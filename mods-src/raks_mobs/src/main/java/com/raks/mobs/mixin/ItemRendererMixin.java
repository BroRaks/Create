package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fish.FishingRodTipPos;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.ItemRenderer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🎣 낚싯줄 시작점 = 실제로 그려진 낚싯대 모델 팁 (2026-12-29).
 *
 *   `ItemRenderer.renderStatic(LivingEntity, ItemStack, ItemDisplayContext, boolean leftHand, PoseStack, …)` HEAD 에서
 *   손에 든 낚싯대(kubejs:rod_*)를 그리려는 poseStack 행렬을 그대로 FishingRodTipPos.captureRenderPose 에 넘긴다.
 *   이 메서드는 1인칭 손(ItemInHandRenderer.renderItem)과 3인칭 손(ItemInHandLayer → renderItem)이 모두 거치는
 *   유일한 진입점이라, sway(시선 회전 지연)·스윙 애니·장착 딥·팔 포즈·3인칭 팔 각도까지 전부 포함한
 *   "그 프레임에 실제로 그려진 모델 좌표계"를 받는다.
 *
 *   · ItemTransform(firstperson / thirdperson display) 과 translate(-0.5) 는 captureRenderPose 안에서 FishingRodTipPos 가
 *     바닐라 ItemTransform.apply 와 같은 순서로 곱한다(20개 모델 공통 display 값 — QA 가 JSON 20개와 대조).
 *   · 다른 문맥(GUI·땅·액자·화면 아이콘)은 ctx 필터로 무시. 플레이어가 아닌 엔티티도 무시.
 */
@Mixin(ItemRenderer.class)
public abstract class ItemRendererMixin {

    @Inject(method = "renderStatic(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemDisplayContext;ZLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/world/level/Level;III)V",
            at = @At("HEAD"))
    private void raks_mobs$captureRodTip(LivingEntity entity, ItemStack stack, ItemDisplayContext ctx, boolean leftHand,
                                         PoseStack poseStack, MultiBufferSource buffer, Level level,
                                         int packedLight, int packedOverlay, int seed, CallbackInfo ci) {
        try {
            if (entity instanceof Player player && poseStack != null) {
                FishingRodTipPos.captureRenderPose(player, stack, ctx, leftHand, poseStack.last().pose());
            }
        } catch (Throwable ignored) {}
    }
}
