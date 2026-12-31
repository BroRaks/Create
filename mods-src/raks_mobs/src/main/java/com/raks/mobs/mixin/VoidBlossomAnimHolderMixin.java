package com.raks.mobs.mixin;

import com.cerbon.bosses_of_mass_destruction.entity.custom.gauntlet.AnimationHolder;
import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity;
import com.cerbon.bosses_of_mass_destruction.entity.util.BaseEntity;
import com.raks.mobs.client.fx.VoidBlossomMotionClient;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🌸 공허의 꽃 전용 모션 — 엔티티 이벤트 바이트 90/91/92 → 새 GeckoLib 클립 (클라 믹신 · 2026-12-31).
 *
 *  · BOMD AnimationHolder.handleEntityEvent(byte) HEAD.
 *      원작 사용 바이트: 4 spike · 5 spike_wave · 7 spore · 8 leaf_blade · 9 blossom · 10 spawn · 3 death · 6 stop.
 *      미사용 바이트:
 *        90 → raks_bloom_coil   (VB-1 공허의 개화 충전 · 180틱)
 *        91 → raks_petal_slam   (VB-2 꽃잎 앞강타 · 64틱)
 *        92 → raks_spore_recoil (VB-3 포자 난사 반동 · 80틱)
 *      이 바이트들은 VoidBlossomEntity 일 때만 가로채 nextAnimation = new Animation(name, "idle") 로 세팅하고,
 *      원작 컨트롤러 핸들러(forceAnimationReset → thenPlay(name).thenLoop("idle"))가 그대로 재생하게 둔다(ci.cancel).
 *      바이트 6(stopAttackByte)은 원작 경로로 통과 → doIdleAnimation=true → idle 복귀.
 *  · 그 외 바이트·다른 BOMD 보스는 원본 그대로 통과.
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.entity.custom.gauntlet.AnimationHolder", remap = false)
public abstract class VoidBlossomAnimHolderMixin {

    @Shadow @Final private BaseEntity entity;
    @Shadow private AnimationHolder.Animation nextAnimation;
    @Shadow private boolean doIdleAnimation;

    @Inject(method = "handleEntityEvent(B)V", at = @At("HEAD"), cancellable = true, remap = false)
    private void raks_mobs$voidCustomMotion(byte status, CallbackInfo ci) {
        try {
            if (status < 90 || status > 92) return;
            if (!(this.entity instanceof VoidBlossomEntity)) return;
            String name;
            if (status == 90) name = "raks_bloom_coil";
            else if (status == 91) name = "raks_petal_slam";
            else name = "raks_spore_recoil";
            this.doIdleAnimation = false;
            this.nextAnimation = new AnimationHolder.Animation(name, "idle");
            VoidBlossomMotionClient.onEvent(this.entity, status);
            ci.cancel();
        } catch (Throwable ignored) {}
    }
}
