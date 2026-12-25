package com.raks.mobs.client.fish;

import net.minecraft.client.model.PlayerModel;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import com.raks.mobs.fish.FishItems;

/**
 * 🐟 물고기 양손 번쩍 자랑(show_off) — 3인칭 플레이어 포즈 (PlayerModelMixin → setupAnim TAIL).
 *
 *   양팔을 머리 위로 쭉(−190°) 올려 바깥으로 ±14° 벌리고, 머리를 −12° 젖혀 물고기를 올려다본다.
 *   (바닐라 HumanoidModel: 오른팔 피벗 x=−5 이라 바깥으로 벌리려면 rightArm.zRot 음수 · leftArm.zRot 양수)
 *   허리 −4° · 다리 ±4° 로 균형. 시작 0.2초 동안 ease-out 으로 바닐라 자세 → 자랑 자세.
 *   손 위치 실측(±0.43, 1.85, −0.08 블록)에 맞춰 Fish3DRenderer.renderShowOff 가 머리 위(1.90블록)에 물고기를 얹는다.
 */
public final class FishShowPose {
    private static final float ARM_X = (float) Math.toRadians(-190.0);
    private static final float ARM_Z = (float) Math.toRadians(14.0);
    private static final float HEAD_X = (float) Math.toRadians(-12.0);
    private static final float BODY_X = (float) Math.toRadians(-4.0);
    private static final float LEG_Z = (float) Math.toRadians(4.0);

    private FishShowPose() {}

    /** 자랑 중이거나 물고기를 들고 있어 만세 포즈를 취해야 하는 플레이어인가. */
    public static boolean isPosing(Player player) {
        if (player == null) return false;
        // 물고기를 들고만 있어도 양손 만세 자세 (2026-12-25 형락님 — 머리 위 가로 들기)
        return FishShowClientState.get(player.getId()) != null
                || FishItems.isFishItem(player.getMainHandItem())
                || FishItems.isFishItem(player.getOffhandItem());
    }

    public static void apply(PlayerModel<?> model, LivingEntity entity, float ageInTicks) {
        if (model == null || !(entity instanceof Player player)) return;
        FishShowClientState.Show show = FishShowClientState.get(player.getId());
        if (!isPosing(player)) return;
        try {
            float t = show != null ? show.poseEase() : 1.0F;
            float wob = 0.030F * Mth.sin(ageInTicks * TAU / 25.0F);
            model.attackTime = 0F;
            model.rightArm.xRot = Mth.lerp(t, model.rightArm.xRot, ARM_X + wob);
            model.leftArm.xRot = Mth.lerp(t, model.leftArm.xRot, ARM_X - wob);
            model.rightArm.yRot = Mth.lerp(t, model.rightArm.yRot, 0F);
            model.leftArm.yRot = Mth.lerp(t, model.leftArm.yRot, 0F);
            model.rightArm.zRot = Mth.lerp(t, model.rightArm.zRot, -ARM_Z);
            model.leftArm.zRot = Mth.lerp(t, model.leftArm.zRot, ARM_Z);
            model.head.xRot = Mth.lerp(t, model.head.xRot, HEAD_X);
            model.body.xRot = Mth.lerp(t, model.body.xRot, BODY_X);
            model.rightLeg.zRot = Mth.lerp(t, model.rightLeg.zRot, LEG_Z);
            model.leftLeg.zRot = Mth.lerp(t, model.leftLeg.zRot, -LEG_Z);
            // 겉층(모자·재킷·소매·바지)은 바닐라 setupAnim 안에서 본체 자세를 복사해 두므로,
            // TAIL 에서 본체만 바꾸면 겉층이 옛 자세로 남아 머리·몸이 두 개로 겹쳐 보인다.
            // 바꾼 본체 자세를 겉층에 다시 복사해 하나로 맞춘다 (2026-12-25 머리 두 개 버그).
            model.hat.copyFrom(model.head);
            model.jacket.copyFrom(model.body);
            model.rightSleeve.copyFrom(model.rightArm);
            model.leftSleeve.copyFrom(model.leftArm);
            model.rightPants.copyFrom(model.rightLeg);
            model.leftPants.copyFrom(model.leftLeg);
        } catch (Throwable ignored) {}
    }

    private static final float TAU = (float) (Math.PI * 2.0);
}
