package com.raks.mobs.mixin;

import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import software.bernie.geckolib.animatable.GeoAnimatable;
import software.bernie.geckolib.model.GeoModel;

/**
 * 🌸 공허의 꽃(BOMD Void Blossom) 전용 모션 클립 3종 — GeckoLib fallback 애니메이션 리소스 추가 (클라 믹신 · 2026-12-31).
 *
 *  · GeckoLib 4.9.6 GeoModel.getAnimation(animatable, name) 은 메인 리소스(void_blossom.animation.json)에서
 *    이름을 못 찾으면 getAnimationResourceFallbacks(animatable) 배열을 순서대로 뒤진다.
 *  · 소프트웨어 GeckoLib 공용 GeoModel 에 믹신해, animatable 이 VoidBlossomEntity 일 때만
 *    raks_mobs:animations/void_blossom_extra.animation.json 을 fallback 으로 덧붙인다.
 *      → 원작 8클립(idle/spawn/spike/leaf_blade/spike_wave/spore/blossom/death)은 리소스·동작 100% 무변경.
 *      → 새 클립: raks_bloom_coil(180틱) · raks_petal_slam(64틱) · raks_spore_recoil(80틱).
 *  · 다른 BOMD 보스(Lich·Obsidilith·Gauntlet 등)는 instanceof 불일치로 원본 빈 배열 그대로.
 */
@Mixin(targets = "software.bernie.geckolib.model.GeoModel", remap = false)
public abstract class VoidBlossomGeoModelMixin {

    private static final ResourceLocation RAKS_VOID_EXTRA =
            ResourceLocation.fromNamespaceAndPath("raks_mobs", "animations/void_blossom_extra.animation.json");

    @Inject(method = "getAnimationResourceFallbacks(Lsoftware/bernie/geckolib/animatable/GeoAnimatable;)[Lnet/minecraft/resources/ResourceLocation;",
            at = @At("RETURN"), cancellable = true, remap = false)
    private void raks_mobs$voidExtraFallback(GeoAnimatable animatable, CallbackInfoReturnable<ResourceLocation[]> cir) {
        try {
            if (!(animatable instanceof VoidBlossomEntity)) return;
            ResourceLocation[] orig = cir.getReturnValue();
            int n = orig == null ? 0 : orig.length;
            ResourceLocation[] out = new ResourceLocation[n + 1];
            for (int i = 0; i < n; i++) out[i] = orig[i];
            out[n] = RAKS_VOID_EXTRA;
            cir.setReturnValue(out);
        } catch (Throwable ignored) {}
    }
}
