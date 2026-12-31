package com.raks.mobs.mixin;

import com.cerbon.bosses_of_mass_destruction.entity.GeoModel;
import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomCodeAnimations;
import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity;
import com.raks.mobs.client.fx.VoidBlossomMotionClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import software.bernie.geckolib.animation.AnimationState;

/**
 * 🌸 공허의 꽃 전용 모션 — 코드 애니메이션 미세 보정 (클라 믹신 · 2026-12-31).
 *
 *  · VoidBlossomCodeAnimations.animate(VoidBlossomEntity, AnimationState, GeoModel) TAIL.
 *    GeckoLib 4.9.6 은 AnimationProcessor.tickAnimation(키프레임 JSON 적용) **다음에** setCustomAnimations
 *    (→ 이 animate) 를 호출하므로, 여기서 본 회전을 더한 값이 그 프레임의 최종 자세가 된다.
 *  · 원작 코드(Thorns RotY = bodyYaw)는 그대로 실행되고, 그 뒤 VoidBlossomMotionClient.apply 가
 *    전용 모션(90/91/92) 진행 중일 때만 Flower 미세 떨림·VB-3 조준 방향 보간을 더한다.
 *  · 전용 모션이 아닐 때는 상태가 없어 즉시 반환 — 원작 대비 변화 0.
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomCodeAnimations", remap = false)
public abstract class VoidBlossomCodeAnimMixin {

    @Inject(
            method = "animate(Lcom/cerbon/bosses_of_mass_destruction/entity/custom/void_blossom/VoidBlossomEntity;Lsoftware/bernie/geckolib/animation/AnimationState;Lcom/cerbon/bosses_of_mass_destruction/entity/GeoModel;)V",
            at = @At("TAIL"), remap = false)
    private void raks_mobs$customMotionTweak(VoidBlossomEntity animatable, AnimationState<?> data,
                                             GeoModel<VoidBlossomEntity> geoModel, CallbackInfo ci) {
        try {
            VoidBlossomMotionClient.apply(animatable, data, geoModel);
        } catch (Throwable ignored) {}
    }
}
