package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.raks.mobs.client.fish.Fish3DRenderer;
import com.raks.mobs.fish.FishItems;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.ItemEntityRenderer;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🐟 땅에 떨어진 3D 물고기(kubejs:fish_*) — 바닐라 2D 아이콘 대신 cm 비례 3D 물고기를 지면에 눕혀 그린다.
 *   2026-12-29 — 3인칭·다른 플레이어 시야와 같은 WORLD_MAX(10.0블록) 크기를 그대로 쓴다:
 *   400cm 가오리 5.0블록 · 900cm 범고래 10.0블록이 바닥에 놓여도 확연히 다르게 보인다.
 *   · 1마리(count == 1)일 때만 3D 로 그리고, 겹쳐 쌓인 아이콘(count &gt; 1)은 바닐라 경로 그대로 둔다.
 */
@Mixin(ItemEntityRenderer.class)
public abstract class ItemEntityRendererMixin {

    @Inject(method = "render(Lnet/minecraft/world/entity/item/ItemEntity;FFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("HEAD"), cancellable = true)
    private void raks_mobs$fishGround(ItemEntity entity, float entityYaw, float partialTick, PoseStack pose,
                                      MultiBufferSource buffer, int packedLight, CallbackInfo ci) {
        try {
            ItemStack stack = entity.getItem();
            if (stack.getCount() != 1 || !FishItems.isFishItem(stack)) return;
            String base = FishItems.baseOf(stack);
            if (!FishItems.known(base)) return;
            double cm = FishItems.sizeCmOf(stack);
            float S = FishItems.sizeScale(base, cm);

            pose.pushPose();
            try {
                float age = entity.getAge() + partialTick;
                float bob = Mth.sin(age / 10.0F + entity.bobOffs) * 0.1F + 0.1F;
                float spin = entity.getSpin(partialTick);
                // 바닐라 떨어진 아이템처럼 살짝 떠서 둥둥 + 제자리 회전
                pose.translate(0.0F, 0.05F + bob * 0.12F, 0.0F);
                pose.mulPose(Axis.YP.rotationDegrees(spin));
                // 물고기 모델은 머리 −z · 배 밑면 y=0 — 지면에 수평으로 놓는다
                pose.scale(S, S, S);
                pose.translate(0.0F, -FishItems.bottomPx(base) / 16.0F, 0.0F); // px→블록
                Fish3DRenderer.render(pose, base, false, buffer, packedLight, partialTick);
            } finally {
                pose.popPose();
            }
            ci.cancel();
        } catch (Throwable ignored) {
            // 실패하면 취소하지 않고 바닐라 2D 아이콘 렌더로 폴백
        }
    }
}
