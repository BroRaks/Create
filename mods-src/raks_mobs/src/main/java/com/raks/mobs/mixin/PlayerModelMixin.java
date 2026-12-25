package com.raks.mobs.mixin;

import com.raks.mobs.client.combat.CombatRenderHelper;
import com.raks.mobs.client.fish.FishShowPose;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * PlayerModel.setupAnim TAIL — RRPG 차원 플레이어의 팔·몸통 자세를 무기 유형·스윙·가드·패링에 맞게 덮어쓴다.
 * (kubejs:rrpg · kubejs:rrpg_boss 전용 · 생활 월드는 CombatRenderHelper.isRrpg 가 즉시 반환)
 */
@Mixin(PlayerModel.class)
public abstract class PlayerModelMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFF)V", at = @At("TAIL"))
    private void raks_mobs$combatPose(LivingEntity entity, float limbSwing, float limbSwingAmount,
                                      float ageInTicks, float netHeadYaw, float headPitch, CallbackInfo ci) {
        try {
            CombatRenderHelper.applyPose((PlayerModel<?>) (Object) this, entity, limbSwing, limbSwingAmount, ageInTicks);
        } catch (Throwable ignored) {}
        // 🐟 물고기 양손 번쩍 자랑(show_off) — 전투 포즈 뒤에 덮어써 양팔을 머리 위로 올린다
        try {
            FishShowPose.apply((PlayerModel<?>) (Object) this, entity, ageInTicks);
        } catch (Throwable ignored) {}
    }
}
