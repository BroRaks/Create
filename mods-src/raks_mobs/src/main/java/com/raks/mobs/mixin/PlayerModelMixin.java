package com.raks.mobs.mixin;

import com.raks.mobs.client.fish.FishShowPose;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * PlayerModel.setupAnim TAIL — 🐟 물고기 양손 번쩍 자랑(show_off) 포즈만 담당한다.
 * (2026-12-25: 자체 플레이어 전투 모션·스윙·가드·납도 포즈(CombatRenderHelper)는 제거 — 전투는 Epic Fight 가 100% 맡는다.)
 */
@Mixin(PlayerModel.class)
public abstract class PlayerModelMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFF)V", at = @At("TAIL"))
    private void raks_mobs$fishShowPose(LivingEntity entity, float limbSwing, float limbSwingAmount,
                                        float ageInTicks, float netHeadYaw, float headPitch, CallbackInfo ci) {
        try {
            FishShowPose.apply((PlayerModel<?>) (Object) this, entity, ageInTicks);
        } catch (Throwable ignored) {}
    }
}
