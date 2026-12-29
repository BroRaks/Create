package com.raks.mobs.mixin;

import com.ilexiconn.llibrary.server.animation.IAnimatedEntity;
import com.raks.mobs.client.fx.WroughtnautFxHook;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ⚔️ 강철 기사 (mowziesmobs:ferrous_wroughtnaut · Mowzie's Mobs 1.8.2) — 1:1 정확한 피격 칸 장판 클라 훅.
 *
 *  · EntityWroughtnaut.tick() TAIL(클라) 에서 WroughtnautFxHook.onClientTick 을 부른다.
 *  · 원작 애니메이션 상태(getAnimation/getAnimationTick — 클라 동기화)만 읽어,
 *      · 수직 내려찍기(105틱) — 전방 40° · r5.0 부채꼴 칸 + 약점(27~84틱) 등 뒤 140° 칸
 *      · 발구르기(40틱) — 틱별 확산 고리 d=3→4→5→6 정확한 고리 칸
 *      · 360° 회전 베기(59틱 · 원작 콤보 3타 + 커스텀 차징 패턴) — r5.2 원 칸 (24틱 발동)
 *      · 횡베기(50틱)·2연타(36틱) — 바닥 장판 없음
 *    만 RaksFx.knightFx 로 민다(시각 전용 · 원작 판정·모션 무변경).
 *  · RRPG 강철 기사 태그(rrpg_boss_knight) 개체에만 동작 — 생활 월드 자연 개체는 그대로.
 *  · Mowzie's Mobs 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut", remap = false)
public abstract class WroughtnautFxHookMixin {

    @Inject(method = "tick()V", at = @At("TAIL"), remap = false)
    private void raks_mobs$wroughtnautTiles(CallbackInfo ci) {
        try {
            Entity self = (Entity) (Object) this;
            if (self.level() == null || !self.level().isClientSide) return;
            WroughtnautFxHook.onClientTick((IAnimatedEntity) (Object) this, self);
        } catch (Throwable ignored) {}
    }
}
