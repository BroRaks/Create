package com.raks.mobs.mixin;

import com.cerbon.bosses_of_mass_destruction.projectile.PetalBladeProjectile;
import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fx.RaksFxRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ⚔️ 공허의 꽃 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 — 꽃잎 칼날 투사체 렌더 교체 (클라이언트).
 *
 *  · BOMD 1.3.3 PetalBladeRenderer.render(PetalBladeProjectile, float, float, PoseStack, MultiBufferSource, int) HEAD:
 *    원본은 16×16 petal_blade.png 를 0.5배 빌보드 + Axis.Z(-renderRotation) 로 그린다.
 *  · HEAD 에서 RaksFxRenderer.drawPetalBlade(poseStack, buffer, entity, partialTicks) — BL-B 크리스탈 검신
 *    (광휘 보라 → 크리스탈 0xD9C8FF → 백열 코어) + 비행 방향 잔상 꼬리로 교체하고 ci.cancel().
 *    그리지 못하면(false) 원본을 그대로 둔다.
 *  · 자매 렌더러 PetalBladeParticleRenderer(꽃잎 파티클)는 CompositeRenderer 에 그대로 유지된다.
 *  · BOMD 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.client.render.PetalBladeRenderer", remap = false)
public abstract class VoidBlossomPetalBladeRendererMixin {

    @Inject(
            method = "render(Lcom/cerbon/bosses_of_mass_destruction/projectile/PetalBladeProjectile;FFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
            at = @At("HEAD"), cancellable = true, remap = false)
    private void raks_mobs$voidBlossomPetalBlade(PetalBladeProjectile entity, float yaw, float partialTicks,
                                                 PoseStack poseStack, MultiBufferSource buffer, int light,
                                                 CallbackInfo ci) {
        try {
            if (entity != null && RaksFxRenderer.drawPetalBlade(poseStack, buffer, entity, partialTicks)) {
                ci.cancel();
            }
        } catch (Throwable ignored) {}
    }
}
