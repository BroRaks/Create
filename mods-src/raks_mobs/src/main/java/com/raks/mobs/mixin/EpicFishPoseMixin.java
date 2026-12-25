package com.raks.mobs.mixin;

import com.raks.mobs.client.fish.FishShowPose;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.lang.reflect.Field;

/**
 * Epic Fight PPlayerRenderer.prepareVanillaModel TAIL — 🐟 물고기 만세 포즈를 Epic 애니메이션 모델에도 전달.
 *
 *   상대방 화면에서는 다른 플레이어가 Epic Fight 전투 모드 상태로 남아 애니메이션 모델로 그려지는 경우가 있어,
 *   바닐라 PlayerModel 에 적용한 만세 포즈(PlayerModelMixin)가 화면에 나오지 않고 물고기만 머리 위에 떴다.
 *   Epic 은 아이템 사용 중일 때만 다른 모드의 팔 포즈를 rightArmUsePose/leftArmUsePose 로 가져가
 *   setJointTransforms 에서 관절에 적용하므로, 물고기를 들고 있는 동안 그 필드에 만세 팔 각도를 직접 넣어 준다.
 *   (2026-12-26 형락님: "상대방한테는 물고기 머리위로 들고있는거로 안보이고 물고기만 머리위에있네")
 */
@Pseudo
@Mixin(targets = "yesman.epicfight.client.renderer.patched.entity.PPlayerRenderer", remap = false)
public abstract class EpicFishPoseMixin {
    private static Field rightArmUsePoseField;
    private static Field leftArmUsePoseField;
    private static boolean fieldsResolved;

    @Inject(
            method = "prepareVanillaModel(Lnet/minecraft/client/player/AbstractClientPlayer;"
                    + "Lnet/minecraft/client/model/PlayerModel;"
                    + "Lnet/minecraft/client/renderer/entity/LivingEntityRenderer;F)V",
            at = @At("TAIL"),
            remap = false)
    private void raks_mobs$fishPoseToEpicModel(AbstractClientPlayer player, PlayerModel<?> model,
                                                LivingEntityRenderer<?, ?> renderer, float partialTick,
                                                CallbackInfo ci) {
        try {
            if (model == null || !FishShowPose.isPosing(player)) return;
            if (!fieldsResolved) {
                fieldsResolved = true;
                rightArmUsePoseField = getClass().getDeclaredField("rightArmUsePose");
                rightArmUsePoseField.setAccessible(true);
                leftArmUsePoseField = getClass().getDeclaredField("leftArmUsePose");
                leftArmUsePoseField.setAccessible(true);
            }
            if (rightArmUsePoseField == null || leftArmUsePoseField == null) return;
            // setupAnim TAIL(PlayerModelMixin)이 이미 만세 각도로 맞춰 둔 바닐라 모델 팔 각도를 그대로 전달한다.
            rightArmUsePoseField.set(this, new float[]{model.rightArm.xRot, model.rightArm.yRot, model.rightArm.zRot});
            leftArmUsePoseField.set(this, new float[]{model.leftArm.xRot, model.leftArm.yRot, model.leftArm.zRot});
        } catch (Throwable ignored) {}
    }
}
