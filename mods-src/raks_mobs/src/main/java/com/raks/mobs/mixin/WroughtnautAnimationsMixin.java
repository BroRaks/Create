package com.raks.mobs.mixin;

import com.ilexiconn.llibrary.server.animation.Animation;
import com.raks.mobs.motion.WroughtnautMotions;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * ⚔️ 강철 기사(mowziesmobs:ferrous_wroughtnaut) 전용 모션 4종 주입 — common 믹신(서버·클라 공통).
 *
 *  · EntityWroughtnaut.getAnimations() RETURN 의 배열 끝에 WroughtnautMotions 4종(72/84/96/58틱)을 append 한다.
 *  · LLibrary AnimationHandler.sendAnimationMessage 는 getAnimations() 배열의 index 로 클라에 동기화하므로
 *    새 패킷·새 데이터 없이도 서버·클라가 같은 인스턴스/인덱스로 재생된다.
 *  · 원작 9종 상수·배열 원소는 그대로 보존(뒤에 덧붙이기만 한다).
 *  · Mowzie's Mobs 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut", remap = false)
public abstract class WroughtnautAnimationsMixin {

    @Inject(method = "getAnimations()[Lcom/ilexiconn/llibrary/server/animation/Animation;", at = @At("RETURN"), remap = false)
    private void raks_mobs$extendAnimations(CallbackInfoReturnable<Animation[]> cir) {
        try {
            cir.setReturnValue(WroughtnautMotions.all(cir.getReturnValue()));
        } catch (Throwable ignored) {}
    }
}
