package com.raks.mobs.mixin;

import com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut;
import com.ilexiconn.llibrary.server.animation.Animation;
import com.raks.mobs.motion.WroughtnautKeyframes;
import com.raks.mobs.motion.WroughtnautMotions;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ⚔️ 강철 기사 전용 모션 키프레임 — 클라 믹신.
 *
 *  · ModelWroughtnaut.animate(EntityWroughtnaut;FFFFF)V TAIL.
 *    원작 animate 가 setDefaultAngles(기본 자세) 후 원작 9종 분기를 지나면, 새 모션 duration 에는
 *    원작 분기가 하나도 매칭되지 않아 기본 자세 그대로 끝난다 → TAIL 에서 원작 animator 에
 *    전용 키프레임(WroughtnautKeyframes)을 채운다. 원작 9종 분기·동작은 손대지 않는다.
 *  · Mowzie's Mobs 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.bobmowzie.mowziesmobs.client.model.entity.ModelWroughtnaut", remap = false)
public abstract class WroughtnautModelMixin {

    @Inject(method = "animate(Lcom/bobmowzie/mowziesmobs/server/entity/wroughtnaut/EntityWroughtnaut;FFFFF)V",
            at = @At("TAIL"), remap = false)
    private void raks_mobs$customMotion(EntityWroughtnaut entity, float limbSwing, float limbSwingAmount,
                                        float headYaw, float headPitch, float delta, CallbackInfo ci) {
        try {
            if (entity == null) return;
            Animation a = entity.getAnimation();
            if (a == null || !WroughtnautMotions.isMotion(a)) return;
            WroughtnautKeyframes.apply((Object) this, entity, a, delta);
        } catch (Throwable ignored) {}
    }
}
