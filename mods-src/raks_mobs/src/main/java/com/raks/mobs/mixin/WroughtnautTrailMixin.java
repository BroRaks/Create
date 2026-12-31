package com.raks.mobs.mixin;

import com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut;
import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fx.WroughtnautTrail;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ⚔️ 강철 기사 전용 모션 — 무기 궤적 리본 표본 채집 (클라 믹신 · 2026-12-31).
 *
 *  · RenderWroughtnaut.render(EntityWroughtnaut;FFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V
 *    RETURN — super.render 로 모델 본 포즈(rotateAngle/rotationPoint)가 확정된 시점.
 *  · LivingEntityRenderer.getModel() 으로 ModelWroughtnaut 을 꺼내 axeBladeRight/Left 의 월드 위치를
 *    WroughtnautTrail.sample 에 넘긴다(실제 표본 여부·구간 판정은 WroughtnautTrail 내부 — 태그·전용 모션만).
 *  · 원작 렌더 결과는 그대로 두고 아무것도 바꾸지 않는다(추가 표본 채집만).
 *  · Mowzie's Mobs 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.bobmowzie.mowziesmobs.client.render.entity.RenderWroughtnaut", remap = false)
public abstract class WroughtnautTrailMixin {

    @Inject(
            method = "render(Lcom/bobmowzie/mowziesmobs/server/entity/wroughtnaut/EntityWroughtnaut;FFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("RETURN"), remap = false)
    private void raks_mobs$weaponTrail(EntityWroughtnaut entity, float yaw, float partialTicks,
                                       PoseStack poseStack, MultiBufferSource buffer, int light, CallbackInfo ci) {
        try {
            Object model = null;
            try {
                model = ((LivingEntityRenderer<?, ?>) (Object) this).getModel();
            } catch (Throwable ignored) {}
            if (model != null) WroughtnautTrail.sample(entity, model, partialTicks);
        } catch (Throwable ignored) {}
    }
}
